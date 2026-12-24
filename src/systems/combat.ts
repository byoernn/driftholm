import { TUNING } from '../config/tuning';
import { clamp, DEG, Rng } from '../core/math';
import type { BaseSim } from './base';
import { newEnemy, stepBomber, stepSwarmer, type Enemy, type EnemyCtx, type EnemyType, type GliderTarget, type TargetGeo, type TargetRef } from './enemies';
import { chainHitDamage, chainTargets, pickWeighted, redirectToRod, type StrikeTarget } from './storm';
import { buildingStats, rodRadius } from './types';
import { stepSoarer, type CoreHook, type SealHook, type SoarerCtx } from './soarer';
import { stepClamp, type ClampCtx } from './clamp';

/**
 * Kampf-Simulation (M3 3, 5, 12) – rein logisch: Gegner-Pool, Feindbolzen, Bomben, Spielergeschosse, Schadensregeln
 * (Kuppel-Dämpfung mit Energiekosten, Bomben-Flächenschaden), Beute. Läuft im festen Physikschritt (Simulationszeit).
 */

/** Gelände und Lage der Ziele – vom Spiel gesetzt (Tests: flacher Boden). */
export interface CombatWorld {
  /** Geländehöhe; null = kein Boden (Himmel) */
  groundAt(x: number, z: number): number | null;
  /** Bodenhöhe am Herzstein (Unterkante des Herzstein-Colliders) */
  heartBase: number;
  /** Unterkante der Sockelscheibe */
  socketBase(id: number): number;
}

/** wave = Welle des Schützen (Wellenende wartet, bis Bolzen und Bomben der Welle weg sind) */
export interface Bolt { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; damage: number; serial: number; wave: number }
export interface Bomb { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; damage: number; serial: number; fallTime: number; wave: number; /** M9 10.3: Schlackenbrocken der Glutesse (kein Bombenkreis, keine Glut-Wirkung; Splitter reach m) */ slag: boolean; reach: number }
/** Herkunft eines Spielergeschosses: bemannter Turm, Automatik, Gleiter */
/** M7: 'chain' = Kettenblitz eines Blitzfängers */
export type ShotSource = 'manned' | 'auto' | 'glider' | 'hail' | 'chain';
/** M4 5: Hagel-Geschoss mit Zeitzünder (fliegt gerade, platzt nach fuse s) */
/** M7 Stufe 3 (V3): Funkenflug – Glut einer Bombe, die in einer Böe nach Lee getragen wird und dort landet */
export interface Ember { alive: boolean; x: number; y: number; z: number; tx: number; ty: number; tz: number; t: number; time: number; wave: number }
/** M9 7.2: Glutpfeil eines Seglers (fliegt geradlinig zum Zielpunkt, Einschlag nach time s) */
export interface Dart { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; time: number; damage: number; wave: number; serial: number }
/**
 * M9 8.2: festgekrallte Krampe – nicht mehr im Gegner-Pool (kein Ziel für Türme, zählt nicht fürs Wellenende). Haltepunkt am Dach
 * (Versatz ox/oz zur Sockelmitte, Höhe y), Schaden sammelt sich in acc und geht je clamp.tick s als ein Treffer ans Gebäude.
 */
export interface Latch { alive: boolean; id: number; socket: number; ox: number; oz: number; y: number; yaw: number; acc: number; t: number; wave: number; age: number; /** Sprünge der Krampe bisher */ hops: number }
/** Korrekturrunde 4c: Schadens-Faktor einer Krallung nach `age` s Haltedauer bei `n` Krampen am selben Gebäude */
export function clampDpsMul(age: number, n: number): number {
  const C = TUNING.enemies.clamp;
  return Math.min(C.rampMax, 1 + C.rampPerSec * Math.max(0, age - C.rampDelay)) * (1 + C.stackMul * Math.max(0, n - 1));
}
/** M9 8.2: gelöste/abgefallene Krampe fällt in die Wolken (nur Bild) */
export interface ClampFall { alive: boolean; x: number; y: number; z: number; vx: number; vz: number; t: number; yaw: number; spin: number }
export interface HailShell { alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; fuse: number; socket: number; serial: number }
export interface Shot {
  alive: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; gravity: number;
  damage: number; source: ShotSource; serial: number;
  /** letzte Position (für die Leuchtspur der Darstellung) */
  px: number; py: number; pz: number;
}

export type DamageTarget = { kind: 'heart' } | { kind: 'socket'; id: number } | { kind: 'glider' };
/** M7 Stufe 3: Herkunft eines Schadens (V3 misst nur Bomben- und Funkenflug-Treffer, nicht Blitze) */
export type DamageSource = 'bomb' | 'bolt' | 'strike' | 'ember' | 'dart' | 'clamp' | 'slag' | 'debug';

export type CombatEvent =
  | { kind: 'enemyHit'; id: number; type: EnemyType; x: number; y: number; z: number; source: ShotSource | 'debug'; kill: boolean }
  /** source 'script' = killEnemy/killAll (Ablauf-Tests, kein Treffer) */
  | { kind: 'kill'; id: number; type: EnemyType; x: number; y: number; z: number; source: ShotSource | 'debug' | 'script'; loot: number; wave: number }
  | { kind: 'escaped'; id: number; type: EnemyType; wave: number }
  | { kind: 'boltFired'; x: number; y: number; z: number }
  | { kind: 'bombDropped'; x: number; y: number; z: number; fallTime: number }
  | { kind: 'bombExploded'; x: number; y: number; z: number; air: boolean; /** M9 10.3: Schlackenbrocken */ slag?: boolean }
  | { kind: 'boltImpact'; x: number; y: number; z: number }
  | { kind: 'damage'; target: DamageTarget; amount: number; absorbed: number; pylon: number; x: number; y: number; z: number; src: DamageSource }
  | { kind: 'domePass'; pylon: number; x: number; y: number; z: number }
  // M4 5: Hagelturm
  | { kind: 'hailFired'; socket: number; x: number; y: number; z: number }
  | { kind: 'hailBurst'; socket: number; x: number; y: number; z: number; hits: number; bombs: number }
  | { kind: 'bombIntercepted'; socket: number; x: number; y: number; z: number; slag?: boolean }
  /** M5 QA F1: Bombe/Bolzen der plündernden Räuber verpufft harmlos in der Luft (kleiner Effekt, kein Schaden) */
  | { kind: 'fizzle'; x: number; y: number; z: number; bomb: boolean }
  /** M7 4.3: Blitzmal beginnt (Ziel nach dem Umlenken), Einschlag; nudge = Figur geschubst (Richtung) */
  | { kind: 'strikeWarn'; target: StrikeTarget['kind']; socket: number; from: number; x: number; y: number; z: number; /** M7 8.2: Warnzeit des Blitzrufs (fehlt = storm.strike.warn) */ warn?: number }
  | { kind: 'strike'; target: StrikeTarget['kind']; socket: number; from: number; x: number; y: number; z: number; top: number; damage: number; nudge: boolean; nx: number; nz: number }
  /** M7 5.3: Ladung im Mast (overflow: voll, +E) bzw. ausgegeben */
  | { kind: 'rodCharge'; socket: number; overflow: boolean; energy: number; x: number; y: number; z: number }
  | { kind: 'chain'; socket: number; pts: number[]; hits: number }
  | { kind: 'sparkDome'; socket: number; time: number; x: number; y: number; z: number }
  | { kind: 'rodEnergy'; socket: number; energy: number; x: number; y: number; z: number }
  /** M7 7.2: Ladung als Funke in die Sturmlaterne (Lichtbogen Mast → Laterne) */
  | { kind: 'lanternSpark'; socket: number; x: number; y: number; z: number }
  /** M7 Stufe 3: Funkenflug – Glut fliegt von (x,y,z) nach (tx,ty,tz) in time s; landet (hit = Gebäude getroffen) */
  | { kind: 'emberThrown'; x: number; y: number; z: number; tx: number; ty: number; tz: number; time: number }
  | { kind: 'emberLand'; x: number; y: number; z: number; hit: boolean }
  /** M9 7.2: Segler – Glutpfeil abgeworfen / eingeschlagen (hit = Gebäude getroffen), Sturz beginnt, Taumeln, Kern gepackt */
  | { kind: 'dartDropped'; id: number; x: number; y: number; z: number }
  | { kind: 'dartImpact'; x: number; y: number; z: number; hit: boolean }
  | { kind: 'soarerDive'; id: number; x: number; y: number; z: number; core: boolean }
  | { kind: 'soarerTumble'; id: number; x: number; y: number; z: number }
  | { kind: 'coreGrabbed'; id: number; core: number; x: number; y: number; z: number }
  /** M9 8.2: Krampe krallt sich fest / wird gelöst (by: Figur, Gebäude weg, Missionsende) / gleitet an überladener Kuppel ab */
  | { kind: 'clampLand'; id: number; socket: number; x: number; y: number; z: number }
  | { kind: 'clampFreed'; id: number; socket: number; x: number; y: number; z: number; by: 'player' | 'gone' | 'end' | 'hop' }
  | { kind: 'clampRepelled'; id: number; socket: number; pylon: number; x: number; y: number; z: number };

/** Abstand eines Punkts zur Oberfläche eines senkrechten Zylinders (0 im Inneren). */
export function distToCylinder(px: number, py: number, pz: number, c: TargetGeo): number {
  const dr = Math.max(0, Math.hypot(px - c.x, pz - c.z) - c.r);
  const dy = py < c.y ? c.y - py : py > c.y + c.h ? py - (c.y + c.h) : 0;
  return Math.hypot(dr, dy);
}

/** Bombenschaden nach Abstand zur Collider-Oberfläche (M3 3.2): voll bis fullRadius, linear auf falloffMin bei falloffRadius, darüber 0. */
export function bombDamage(dist: number, damage: number = TUNING.enemies.bomb.damage, reach = 0): number {
  const B = TUNING.enemies.bomb;
  // M9 10.3: Schlacke mit eigenem Splitterradius (reach > 0; voller Schaden bis zum gleichen Anteil wie bei Bomben)
  const full = reach > 0 ? B.fullRadius * reach / B.falloffRadius : B.fullRadius, fall = reach > 0 ? reach : B.falloffRadius;
  if (dist <= full) return damage;
  if (dist > fall + 1e-9) return 0;
  const t = (dist - full) / (fall - full);
  return damage * (1 - t * (1 - B.falloffMin));
}

/** Parameter t∈[0,1] des Segments a→b am nächsten zur Kugel (Mitte c), wenn der Abstand < r, sonst −1. */
export function segmentSphere(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, r: number): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const len2 = abx * abx + aby * aby + abz * abz;
  let t = len2 > 0 ? ((cx - ax) * abx + (cy - ay) * aby + (cz - az) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const dx = ax + abx * t - cx, dy = ay + aby * t - cy, dz = az + abz * t - cz;
  return dx * dx + dy * dy + dz * dz < r * r ? t : -1;
}

/** Trifft das Segment a→b den senkrechten Zylinder (aufgeblasen um pad)? */
export function segmentCylinder(ax: number, ay: number, az: number, bx: number, by: number, bz: number, c: TargetGeo, pad = 0): boolean {
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 0 ? ((c.x - ax) * abx + (c.z - az) * abz) / len2 : 0;
  t = clamp(t, 0, 1);
  const px = ax + abx * t, pz = az + abz * t, py = ay + (by - ay) * t;
  return Math.hypot(px - c.x, pz - c.z) <= c.r + pad && py >= c.y - pad && py <= c.y + c.h + pad;
}

/** Vorhalt: Abfangpunkt bei Geschossgeschwindigkeit v (eine Iteration, M3 5.1). */
export function leadPoint(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number, tvx: number, tvy: number, tvz: number, v: number, out: { x: number; y: number; z: number; t: number }) {
  const t0 = Math.hypot(tx - ox, ty - oy, tz - oz) / v;
  const px = tx + tvx * t0, py = ty + tvy * t0, pz = tz + tvz * t0;
  const t1 = Math.hypot(px - ox, py - oy, pz - oz) / v;
  out.x = tx + tvx * t1; out.y = ty + tvy * t1; out.z = tz + tvz * t1; out.t = t1;
  return out;
}

const tmpGeo: TargetGeo = { x: 0, y: 0, z: 0, r: 0, h: 0 };
const tmpGeo2: TargetGeo = { x: 0, y: 0, z: 0, r: 0, h: 0 };

export class CombatSim {
  readonly enemies: Enemy[] = [];
  readonly bolts: Bolt[] = [];
  readonly bombs: Bomb[] = [];
  readonly shots: Shot[] = [];
  readonly hailShells: HailShell[] = [];
  /** M7 Stufe 3: Funkenflug (Pool storm.gust.embers.pool) */
  readonly embers: Ember[] = [];
  /** M9 7.2: Glutpfeile der Segler (Pool render.ember.dartPool) */
  readonly darts: Dart[] = [];
  /** M9 7.3: Glutkerne der Mission 7 (von der Mission gesetzt; sonst null) */
  cores: CoreHook | null = null;
  /** M9 9.2: Siegelringe der Mission 9 (Wächter) – von der Mission gesetzt */
  seals: SealHook | null = null;
  /** M9 9.2: lebende Wächter am Ring i (Zählung ohne Allokation) */
  guardsAt(i: number): number { let n = 0; for (const e of this.enemies) if (e.alive && e.type === 'soarer' && e.guard === i) n++; return n; }
  /** M9 9.2: Wächter am Ring i (alle: −1) geben auf und werden gewöhnliche Segler der Welle wave (Siegel zu) bzw. drehen ab (Sieg) */
  releaseGuards(i: number, leave: boolean) {
    for (const e of this.enemies) {
      if (!e.alive || e.type !== 'soarer' || e.guard < 0 || (i >= 0 && e.guard !== i)) continue;
      e.guard = -1;
      if (leave) { e.state = 'leave'; e.countedOut = true; e.col = -1; } else { e.state = 'approach'; e.col = -1; e.st = 0; }
    }
  }
  /** M9 V10: Zähler – Glutpfeile, Taumeln */
  readonly soarerStats = { darts: 0, dartHits: 0, tumbles: 0, dives: 0, grabs: 0, guards: 0 };
  /** Zahl der erschienenen Segler (Messung) */
  soarerSpawned = 0;
  private soarerCtx!: SoarerCtx;
  /** M9 8.2: festgekrallte Krampen (Pool enemies.clamp.maxAttached) und fallende (nur Bild, Pool render.ember.clampFall) */
  readonly latches: Latch[] = [];
  readonly clampFalls: ClampFall[] = [];
  /** M9 V11–V13: Zähler – erschienen, festgekrallt, gelöst (Figur), abgeglitten, Abschüsse, Blockade-Zeit (Gebäude·s), Schaden */
  readonly clampStats = { spawned: 0, latched: 0, freed: 0, repelled: 0, kills: 0, blockTime: 0, damage: 0, hops: 0 };
  private clampCtx!: ClampCtx;
  /** M4 5: abgefangene Bomben, Salven-Treffer je Sockel (Debug state().hail) */
  readonly hailBombs: number[] = [];
  readonly hailHits: number[] = [];
  readonly rng = new Rng(TUNING.mission.seed);
  /** KI an (Debug setEnemyAI): aus = Gegner schweben und feuern nicht */
  aiEnabled = true;
  /** Gleiter als Ziel/Treffer-Empfänger (Gleiter-Arbeitspaket setzt beides) */
  glider: GliderTarget | null = null;
  onGliderHit: ((amount: number) => void) | null = null;
  /** Zusätzliche Trefferprüfung für Spielergeschosse (Übungsballons M1); true = verbraucht */
  extraHit: ((ax: number, ay: number, az: number, bx: number, by: number, bz: number) => boolean) | null = null;
  events: CombatEvent[] = [];
  /** abgefangene Energie gesamt (E), letzter Schaden */
  absorbedEnergy = 0;
  lastDamage: { target: string; amount: number; absorbed: number } | null = null;
  shotsFired = 0;
  /** M7 7.2: Sturmlaterne (Mission 4) – nimmt Ladungen bei Vorrang Wartung als Funken an (gesetzt von Mission) */
  sparkSink: { accepts(): boolean; add(socket: number): boolean } | null = null;
  /** M7 4.3: Lage der Figur (Blitz-Abstand, Schubs) – null = keine Figur auf der Insel */
  player: { x: number; y: number; z: number } | null = null;
  /** M7 Statistik: Blitze nach Ziel, gefangene Gebäude-Blitze, Kettenblitz-Schaden/-Abschüsse, Funkenkuppeln, Wartungs-E */
  readonly strikeStats = { ground: 0, building: 0, rod: 0, buildingAimed: 0, caught: 0, damage: 0, chainDamage: 0, chainKills: 0, chains: 0, domes: 0, energy: 0, overflow: 0, nudges: 0, sparks: 0 };
  private readonly heights: number[] = [];
  private readonly rodSpots: { x: number; z: number; r: number }[] = [];
  /** Kettenblitz: erstes Ziel + hops Sprünge (Länge aus den Spielwerten, einmal angelegt) */
  private readonly chainIdx: number[] = new Array<number>(TUNING.combat.rod.chain.hops + 1).fill(0);
  private serial = 0;
  private nextId = 1;
  /**
   * M7 8.2: freigehaltene Pool-Plätze (Sturmträger: poolSlots minus lebende Teile) – andere Gegner erscheinen nur, solange mehr
   * Plätze frei sind. Teile selbst (type 'carrier') nutzen sie.
   */
  reserve = 0;
  private ctx: EnemyCtx;

  constructor(readonly sim: BaseSim, public world: CombatWorld) {
    const C = TUNING.combat;
    for (let i = 0; i < C.maxEnemies; i++) this.enemies.push(newEnemy(-1));
    for (let i = 0; i < C.maxEnemyShots; i++) this.bolts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, damage: 0, serial: 0, wave: 0 });
    for (let i = 0; i < C.maxBombs; i++) this.bombs.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, damage: 0, serial: 0, fallTime: 0, wave: 0, slag: false, reach: 0 });
    for (let i = 0; i < TUNING.storm.gust.embers.pool; i++) this.embers.push({ alive: false, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, t: 0, time: 0, wave: 0 });
    for (let i = 0; i < TUNING.render.ember.dartPool; i++) this.darts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, time: 0, damage: 0, wave: 0, serial: 0 });
    for (let i = 0; i < TUNING.enemies.clamp.maxAttached; i++) this.latches.push({ alive: false, id: 0, socket: -1, ox: 0, oz: 0, y: 0, yaw: 0, acc: 0, t: 0, wave: 0, age: 0, hops: 0 });
    for (let i = 0; i < TUNING.render.ember.clampFall; i++) this.clampFalls.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vz: 0, t: 0, yaw: 0, spin: 0 });
    for (let i = 0; i < C.hail.maxShells; i++) this.hailShells.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fuse: 0, socket: -1, serial: 0 });
    for (let i = 0; i < sim.sockets.length; i++) { this.hailBombs.push(0); this.hailHits.push(0); this.heights.push(0); this.rodSpots.push({ x: 0, z: 0, r: 0 }); }
    // M7 4.3: Blitz-Zielwahl und -Einschlag liefert der Kampf (Sturm plant nur die Zeit)
    sim.storm.pick = (out, groundOnly, r) => this.pickStrike(out, groundOnly, r);
    sim.storm.impact = (t, mul) => this.strikeImpact(t, mul);
    for (let i = 0; i < C.maxPlayerShots; i++) this.shots.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, gravity: 0, damage: 0, source: 'auto', serial: 0, px: 0, py: 0, pz: 0 });
    const self = this;
    this.ctx = {
      rng: this.rng,
      targetGeo: (ref, out) => this.targetGeo(ref, out),
      pickTarget: (e) => this.pickTarget(e),
      get glider() { return self.glider; },
      heartX: 0, heartZ: 0,
      get heartBase() { return self.world.heartBase; },
      get heartTop() { return self.world.heartBase + TUNING.heart.height; },
      groundAt: (x, z) => this.world.groundAt(x, z),
      fireBolt: (e, tx, ty, tz) => this.fireBolt(e, tx, ty, tz),
      dropBomb: (e) => this.dropBomb(e),
      escaped: (e) => this.escape(e),
    };
    this.soarerCtx = {
      get ember() { return self.sim.ember; },
      get base() { return self.world.heartBase; },
      get heartTop() { return self.world.heartBase + TUNING.heart.height; },
      groundAt: (x, z) => this.world.groundAt(x, z),
      pickTarget: (e) => this.pickSoarerTarget(e),
      targetGeo: (id, out) => this.targetGeo(id, out),
      get cores() { return self.cores; },
      get seals() { return self.seals; },
      dropDart: (e, tx, ty, tz) => this.dropDart(e, tx, ty, tz),
      escaped: (e) => this.escape(e),
    };
    this.clampCtx = {
      get heartTop() { return self.world.heartBase + TUNING.heart.height; },
      pickTarget: (e) => this.pickClampTarget(e),
      targetGeo: (id, out) => this.targetGeo(id, out),
      repels: (id) => this.repels(id) >= 0,
      canLatch: () => this.latchCount() < TUNING.enemies.clamp.maxAttached,
      latch: (e, id) => this.latch(e, id),
      repelled: (e, id) => { this.clampStats.repelled++; const p = this.repels(id); this.events.push({ kind: 'clampRepelled', id: e.id, socket: id, pylon: p, x: e.x, y: e.y, z: e.z }); },
      escaped: (e) => this.escape(e),
    };
  }

  // ---------- M9 8.2: Krampen ----------

  /** Rang eines Gebäudes in targetOrder (bemannter Turm eigener Rang); −1 = kein Ziel */
  private clampRank(id: number): number {
    const s = this.sim.sockets[id];
    if (!s || s.state !== 'ready' || !s.type) return -1;
    const order = TUNING.enemies.clamp.targetOrder;
    const key = s.type === 'turret' && this.manned === id ? 'mannedTurret' : s.type;
    const k = order.indexOf(key);
    return k < 0 ? order.length : k;
  }

  /** Bemannter Turm (Sockel-ID, −1 = keiner) – setzt das Spiel */
  manned = -1;

  /**
   * Überladene Kuppel über einem Gebäude (Vorrang Schild, Überladung ≥ repelBoost): Pylon-ID, sonst −1. Der Pylon selbst ist
   * geschützt, wenn seine eigene Kuppel überladen ist.
   */
  repels(id: number): number {
    const s = this.sim.sockets[id];
    if (!s || this.sim.boostEff < TUNING.enemies.clamp.repelBoost) return -1;
    return this.coveringPylon(s.x, s.z);
  }

  /** Ziel einer Krampe: bester Rang, dann das nächste; ohne Gebäude unter überladener Kuppel; −1 = keins */
  pickClampTarget(e: { x: number; z: number }): number {
    let best = -1, bestRank = Infinity, bestD = Infinity;
    const spread = TUNING.enemies.clamp.spread;
    for (const s of this.sim.sockets) {
      let rank = this.clampRank(s.id);
      if (rank < 0 || this.repels(s.id) >= 0) continue;
      // Stufe 4a (Lead): Krampen verteilen sich – je schon festgekrallter bzw. anfliegender Krampe rückt ein Ziel spread Ränge nach hinten
      if (spread > 0) {
        let n = this.latchedAt(s.id);
        for (const q of this.enemies) if (q.alive && q.type === 'clamp' && q !== e && q.target === s.id) n++;
        rank += n * spread;
      }
      const d = Math.hypot(s.x - e.x, s.z - e.z);
      if (rank < bestRank || (rank === bestRank && d < bestD)) { bestRank = rank; bestD = d; best = s.id; }
    }
    return best;
  }

  latchCount(): number { let n = 0; for (const l of this.latches) if (l.alive) n++; return n; }

  /** festgekrallte Krampen an einem Gebäude */
  latchedAt(socket: number): number { let n = 0; for (const l of this.latches) if (l.alive && l.socket === socket) n++; return n; }

  /** Krampe krallt sich fest: verlässt den Gegner-Pool (kein Abschuss, kein Entkommen), Gebäude blockiert */
  private latch(e: Enemy, socket: number) {
    const l = this.latches.find((q) => !q.alive);
    const s = this.sim.sockets[socket];
    if (!l || !s) return;
    e.alive = false;
    const k = this.latchedAt(socket);
    // Haltepunkt: am Dachrand verteilt (je weitere Krampe 120° weiter), Höhe = Collider-Oberkante
    const g = tmpGeo;
    this.targetGeo(socket, g);
    const a = Math.atan2(e.z - s.z, e.x - s.x) + k * (Math.PI * 2 / 3);
    const r = g.r * 0.55;
    l.alive = true; l.id = e.id; l.socket = socket; l.ox = Math.cos(a) * r; l.oz = Math.sin(a) * r; l.y = g.y + g.h; l.yaw = a;
    l.acc = 0; l.t = 0; l.wave = e.wave; l.age = 0; l.hops = e.hops;
    s.clamps++;
    this.clampStats.latched++;
    this.events.push({ kind: 'clampLand', id: e.id, socket, x: s.x + l.ox, y: l.y, z: s.z + l.oz });
  }

  /** Krampe lösen (Figur, Gebäude weg, Missionsende): fällt in die Wolken. Kein Abschuss, keine Beute. */
  private unlatch(l: Latch, by: 'player' | 'gone' | 'end') {
    if (!l.alive) return;
    l.alive = false;
    const s = this.sim.sockets[l.socket];
    if (s && s.clamps > 0) s.clamps--;
    const x = (s ? s.x : 0) + l.ox, z = (s ? s.z : 0) + l.oz;
    if (by === 'player') this.clampStats.freed++;
    const f = this.clampFalls.find((q) => !q.alive) ?? this.clampFalls[0];
    if (f) {
      const C = TUNING.enemies.clamp, r = Math.hypot(l.ox, l.oz) || 1;
      f.alive = true; f.x = x; f.y = l.y; f.z = z; f.t = 0; f.yaw = l.yaw; f.spin = (l.id % 2 ? 1 : -1) * 3;
      f.vx = l.ox / r * C.fallSpeed * 0.4; f.vz = l.oz / r * C.fallSpeed * 0.4;
    }
    this.events.push({ kind: 'clampFreed', id: l.id, socket: l.socket, x, y: l.y, z, by });
  }

  /**
   * Korrekturrunde 4c: Krampe hat ihr Gebäude zerstört – sie löst sich und fliegt als Gegner das nächste Ziel an (gleiche Welle, zählt
   * nicht neu als erschienen). Kein Platz im Gegner-Pool bzw. keine Welle mehr: fällt ab wie bisher.
   */
  private hop(l: Latch) {
    const s = this.sim.sockets[l.socket];
    if (!s || l.hops >= TUNING.enemies.clamp.hopMax || this.sim.mission.phase !== 'attack' || (this.sim.mission.id === 'm9' && !TUNING.missions.m9.clampRamp)) { this.unlatch(l, 'gone'); return; }
    const x = s.x + l.ox, z = s.z + l.oz, y = l.y + 1, wave = l.wave, hops = l.hops + 1;
    l.alive = false;
    if (s.clamps > 0) s.clamps--;
    this.events.push({ kind: 'clampFreed', id: l.id, socket: l.socket, x, y: l.y, z, by: 'hop' });
    const id = this.spawn('clamp', x, y, z, { yaw: l.yaw, wave });
    if (id >= 0) { this.clampStats.spawned--; this.clampStats.hops++; const e = this.get(id); if (e) e.hops = hops; }
  }

  /** Figur löst eine Krampe an diesem Gebäude (Korrekturrunde 4c: die am längsten sitzende zuerst – sie schadet am meisten). true = gelöst */
  freeClamp(socket: number): boolean {
    let best: Latch | null = null;
    for (const l of this.latches) if (l.alive && l.socket === socket && (!best || l.age > best.age)) best = l;
    if (!best) return false;
    this.unlatch(best, 'player');
    return true;
  }

  /** alle festgekrallten Krampen lösen (Sieg, Niederlage, Laden) */
  releaseClamps(by: 'end' | 'gone' = 'end'): number {
    let n = 0;
    for (const l of this.latches) if (l.alive) { this.unlatch(l, by); n++; }
    return n;
  }

  /**
   * Korrekturrunde 4c (Review 3): Abgleich nach dem Laden – der Speicherstand nennt je Gebäude nur die Zahl der Krampen (SocketSim.clamps).
   * Fehlen Krallungen, werden sie mit neu verteilten Haltepunkten angelegt (Haltedauer 0); überzählige fallen still weg. Kostet je Schritt
   * nur einen Zählvergleich.
   */
  private syncLatches() {
    let want = 0;
    for (const s of this.sim.sockets) want += s.clamps;
    if (want === this.latchCount()) return;
    const g = tmpGeo;
    for (const s of this.sim.sockets) {
      const gone = s.state !== 'ready' || !s.type;
      if (gone) s.clamps = 0;
      let have = this.latchedAt(s.id);
      // Gebäude weg (Bombe, Abriss) ⇒ abfallen wie bisher; sonst (Laden) überzählige still verwerfen
      for (const l of this.latches) {
        if (have <= s.clamps || !l.alive || l.socket !== s.id) continue;
        if (gone) this.unlatch(l, 'gone'); else l.alive = false;
        have--;
      }
      while (have < s.clamps) {
        const l = this.latches.find((q) => !q.alive);
        if (!l || !this.targetGeo(s.id, g)) { s.clamps = have; break; }
        const a = have * (Math.PI * 2 / 3) + s.id;
        l.alive = true; l.id = -1 - s.id * 8 - have; l.socket = s.id; l.ox = Math.cos(a) * g.r * 0.55; l.oz = Math.sin(a) * g.r * 0.55; l.y = g.y + g.h; l.yaw = a;
        l.acc = 0; l.t = 0; l.wave = 0; l.age = 0; l.hops = 0;
        have++;
      }
    }
  }

  /** Krampen-Schritt: Schaden je tick (Kuppeln dämpfen), Gebäude weg ⇒ abfallen; Fall-Bild */
  private stepLatches(h: number) {
    const C = TUNING.enemies.clamp;
    let blocked = 0;
    // M9 (Kalte Siegel): kein Anstieg, kein Sprung – siehe missions.m9.clampRamp
    const ramp = this.sim.mission.id !== 'm9' || TUNING.missions.m9.clampRamp;
    this.syncLatches();
    for (const l of this.latches) {
      if (!l.alive) continue;
      const s = this.sim.sockets[l.socket];
      if (!s || s.state !== 'ready' || !s.type) { this.unlatch(l, 'gone'); continue; }
      l.age += h;
      // Korrekturrunde 4c (Lead): Schaden steigt mit der Haltedauer (rampPerSec, höchstens rampMax-fach) und je weiterer Krampe am selben
      // Gebäude um stackMul – eine sitzen gelassene Krampe zerstört ihr Gebäude, Lösen lohnt sich klar
      l.acc += C.dps * (ramp ? clampDpsMul(l.age, this.latchedAt(l.socket)) : 1) * TUNING.mission.difficulty.enemyDamage * h;
      l.t += h;
      if (l.t >= C.tick - 1e-9) {
        l.t -= C.tick;
        const a = l.acc; l.acc = 0;
        this.clampStats.damage += this.applyDamage({ kind: 'socket', id: l.socket }, a, 'clamp').applied;
        // Korrekturrunde 4c: hat die Krampe ihr Gebäude zerstört, springt sie zum nächsten Ziel (Abriss/Bombe: fällt ab)
        if (s.state !== 'ready') { this.hop(l); continue; }
      }
    }
    for (const s of this.sim.sockets) if (s.clamps > 0) blocked++;
    this.clampStats.blockTime += blocked * h;
    for (const f of this.clampFalls) {
      if (!f.alive) continue;
      f.t += h;
      f.x += f.vx * h; f.z += f.vz * h; f.y -= C.fallSpeed * h * Math.min(1, f.t * 1.5);
      f.yaw += f.spin * h;
      if (f.t >= C.fallTime) f.alive = false;
    }
  }

  /** M9 7.2: Schritt eines Seglers (KI in soarer.ts) mit Ereignissen beim Zustandswechsel */
  private stepSoarerOne(e: Enemy, h: number) {
    const st0 = e.state, tu0 = e.tumble;
    stepSoarer(e, h, this.soarerCtx);
    if (e.state === 'dive' && st0 !== 'dive') { this.soarerStats.dives++; this.events.push({ kind: 'soarerDive', id: e.id, x: e.x, y: e.y, z: e.z, core: e.core >= 0 }); }
    if (e.tumble > tu0) { this.soarerStats.tumbles++; this.events.push({ kind: 'soarerTumble', id: e.id, x: e.x, y: e.y, z: e.z }); }
    if (e.state === 'carry' && st0 !== 'carry') { this.soarerStats.grabs++; this.events.push({ kind: 'coreGrabbed', id: e.id, core: e.core, x: e.x, y: e.y, z: e.z }); }
  }

  /** M9 7.2: Sturzziel eines Seglers – Steigschlot > Generator > Windrad > anderes Gebäude (je das nächste), nie Herzstein; −1 = keins */
  pickSoarerTarget(e: { x: number; z: number }): number {
    const order = TUNING.enemies.soarer.targetOrder;
    let best = -1, bestRank = Infinity, bestD = Infinity;
    for (const s of this.sim.sockets) {
      if ((s.state !== 'ready' && s.state !== 'building') || !s.type) continue;
      const k = order.indexOf(s.type), rank = k < 0 ? order.length : k;
      const d = Math.hypot(s.x - e.x, s.z - e.z);
      if (rank < bestRank || (rank === bestRank && d < bestD)) { bestRank = rank; bestD = d; best = s.id; }
    }
    return best;
  }

  /** M9 7.2: Glutpfeil von der Lage des Seglers zum Zielpunkt (geradlinig, Flugzeit dartTime s) */
  private dropDart(e: Enemy, tx: number, ty: number, tz: number) {
    const Q = TUNING.enemies.soarer;
    const d = this.oldestOrFree(this.darts);
    d.alive = true; d.x = e.x; d.y = e.y; d.z = e.z; d.t = 0; d.time = Q.dartTime;
    d.vx = (tx - e.x) / Q.dartTime; d.vy = (ty - e.y) / Q.dartTime; d.vz = (tz - e.z) / Q.dartTime;
    d.damage = Q.dartDamage * TUNING.mission.difficulty.enemyDamage;
    d.wave = e.wave; d.serial = this.serial++;
    this.soarerStats.darts++;
    this.events.push({ kind: 'dartDropped', id: e.id, x: e.x, y: e.y, z: e.z });
  }

  /** Glutpfeile fliegen; Einschlag: Splitter an Gebäuden (Abstand zur Collider-Oberfläche ≤ dartSplash), Kuppeln dämpfen wie immer */
  private stepDarts(h: number) {
    const Q = TUNING.enemies.soarer, g = tmpGeo;
    for (const d of this.darts) {
      if (!d.alive) continue;
      const dt = Math.min(h, d.time - d.t);
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      d.t += h;
      if (d.t < d.time - 1e-9) continue;
      d.alive = false;
      let hit = false;
      for (const s of this.sim.sockets) {
        if (!this.targetGeo(s.id, g)) continue;
        if (distToCylinder(d.x, d.y, d.z, g) > Q.dartSplash) continue;
        hit = true;
        this.applyDamage({ kind: 'socket', id: s.id }, d.damage, 'dart');
      }
      if (hit) this.soarerStats.dartHits++;
      this.events.push({ kind: 'dartImpact', x: d.x, y: d.y, z: d.z, hit });
    }
  }

  // ---------- Abfragen ----------

  get heartTop() { return this.world.heartBase + TUNING.heart.height; }

  /** Geometrie eines Ziels; false, wenn es nicht (mehr) existiert. */
  targetGeo(ref: TargetRef, out: TargetGeo): boolean {
    if (ref === 'heart') {
      out.x = 0; out.z = 0; out.y = this.world.heartBase; out.r = TUNING.heart.radius; out.h = TUNING.heart.height;
      return true;
    }
    if (ref === 'glider') {
      const g = this.glider;
      if (!g || !g.present) return false;
      const r = TUNING.glider.hitRadius;
      out.x = g.x; out.z = g.z; out.y = g.y - r; out.r = r; out.h = 2 * r;
      return true;
    }
    const s = this.sim.sockets[ref];
    if (!s || (s.state !== 'ready' && s.state !== 'building' && s.state !== 'demolishing') || !s.type) return false;
    const col = buildingStats(s.type, s.variant!).collider;
    out.x = s.x; out.z = s.z; out.y = this.world.socketBase(ref); out.r = col.radius; out.h = TUNING.build.socketHeight + col.height;
    return true;
  }

  /** Schwärmer-Zielwahl (M3 3.2): nächster fertiger Turm; sonst nächstes Gebäude (auch Baustelle); sonst Herzstein. */
  pickTarget(e: { x: number; z: number }): TargetRef {
    let best = -1, bestD = Infinity;
    for (const s of this.sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'turret') continue;
      const d = Math.hypot(s.x - e.x, s.z - e.z);
      if (d < bestD) { bestD = d; best = s.id; }
    }
    if (best >= 0) return best;
    for (const s of this.sim.sockets) {
      if (s.state !== 'ready' && s.state !== 'building') continue;
      const d = Math.hypot(s.x - e.x, s.z - e.z);
      if (d < bestD) { bestD = d; best = s.id; }
    }
    return best >= 0 ? best : 'heart';
  }

  get(id: number): Enemy | null {
    for (const e of this.enemies) if (e.alive && e.id === id) return e;
    return null;
  }

  /** existierende Gegner (optional nur einer Welle, ohne abgedrehte) */
  count(wave = -1, includeCountedOut = true): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive && (wave < 0 || e.wave === wave) && (includeCountedOut || !e.countedOut)) n++;
    return n;
  }

  /** Feindbolzen und Bomben einer Welle, die noch unterwegs sind */
  projectiles(wave: number): number {
    let n = 0;
    for (const b of this.bolts) if (b.alive && b.wave === wave) n++;
    for (const b of this.bombs) if (b.alive && b.wave === wave) n++;
    for (const e of this.embers) if (e.alive && e.wave === wave) n++;
    for (const d of this.darts) if (d.alive && d.wave === wave) n++;
    return n;
  }

  get boltCount() { let n = 0; for (const b of this.bolts) if (b.alive) n++; return n; }
  get bombCount() { let n = 0; for (const b of this.bombs) if (b.alive) n++; return n; }
  get shotCount() { let n = 0; for (const s of this.shots) if (s.alive) n++; return n; }

  // ---------- Erzeugen / Entfernen ----------

  /** Gegner erzeugen; −1, wenn maxEnemies erreicht. yaw = Anfangskurs (Standard: zum Herzstein). */
  spawn(type: EnemyType, x: number, y: number, z: number, opts: { target?: TargetRef; wave?: number; lateral?: number; yaw?: number; hpMul?: number; guard?: number } = {}): number {
    const e = this.enemies.find((q) => !q.alive);
    if (!e) return -1;
    if (this.reserve > 0 && type !== 'carrier' && type !== 'forge') {
      let free = 0;
      for (const q of this.enemies) if (!q.alive) free++;
      if (free <= this.reserve) return -1;
    }
    const T = TUNING.enemies, D = TUNING.mission.difficulty;
    const S = T.swarmer;
    Object.assign(e, newEnemy(this.nextId++));
    e.alive = true; e.type = type;
    e.x = x; e.y = y; e.z = z;
    e.yaw = opts.yaw ?? Math.atan2(-z, -x);
    e.facingYaw = e.yaw;
    e.maxHp = e.hp = T[type].hp * D.enemyHp * (opts.hpMul ?? 1);
    e.wave = opts.wave ?? 0;
    e.lateral = opts.lateral ?? 0;
    e.state = 'approach';
    e.target = type === 'bomber' ? 'heart' : opts.target ?? this.pickTarget(e);
    if (type === 'swarmer' && opts.target !== undefined && opts.target !== 'heart' && opts.target !== 'glider' && !this.targetGeo(opts.target, tmpGeo)) e.target = this.pickTarget(e);
    const inset = S.circleInset;
    e.orbitR = this.rng.range(S.circleMin + inset, S.circleMax - inset);
    e.orbitUp = this.rng.range(S.circleUpMin, S.circleUpMax);
    e.orbitDir = this.rng.sign();
    e.jinkTimer = this.rng.range(0, S.jinkInterval);
    e.weavePhase = this.rng.range(0, Math.PI * 2);
    e.weaveRate = (Math.PI * 2) / this.rng.range(S.weavePeriodMin, S.weavePeriodMax);
    e.aggroTimer = this.rng.range(0, S.gliderAggroCheck);
    e.groundTimer = this.rng.range(0, 1 / T.groundProbeHz);
    e.groundMin = -Infinity;
    e.fireTimer = 0;
    e.bombsLeft = T.bomber.bombsTotal;
    const v = type === 'bomber' ? T.bomber.speed : type === 'soarer' ? T.soarer.glide : S.speed;
    e.vx = Math.cos(e.yaw) * v; e.vz = Math.sin(e.yaw) * v;
    if (type === 'soarer') {
      // M9 7.2: Kipphöhe je Segler (Herzstein-Oberkante + tipAbove ± tipJitter), Gleitflug zur Säule
      const Q = T.soarer;
      this.soarerSpawned++;
      e.tipY = this.heartTop + Q.tipAbove + this.rng.range(-Q.tipJitter, Q.tipJitter);
      e.target = -1; e.col = -1; e.core = -1; e.vy = -Q.sink;
      // M9 9.2: Wächter am Siegelring
      if (opts.guard !== undefined && opts.guard >= 0) { e.guard = opts.guard; this.soarerStats.guards++; }
    }
    if (type === 'clamp') {
      // M9 8.2: Krampe – Ziel nach targetOrder (nie Herzstein); Kreisen über dem Ziel im Drehsinn orbitDir
      this.clampStats.spawned++;
      e.target = opts.target !== undefined && typeof opts.target === 'number' ? opts.target : this.pickClampTarget(e);
      e.st = 0; e.vy = 0;
      const v0 = TUNING.enemies.clamp.speed;
      e.vx = Math.cos(e.yaw) * v0; e.vz = Math.sin(e.yaw) * v0;
    }
    return e.id;
  }

  /** Alle Gegner, Bolzen, Bomben und Spielergeschosse entfernen (Niederlage, Laden). */
  clearAll() {
    this.heartFloor = 0; this.heartFloorWave = -1;
    this.reserve = 0;
    for (const e of this.enemies) e.alive = false;
    for (const b of this.bolts) b.alive = false;
    for (const b of this.bombs) b.alive = false;
    for (const s of this.shots) s.alive = false;
    for (const s of this.hailShells) s.alive = false;
    for (const e of this.embers) e.alive = false;
    for (const d of this.darts) d.alive = false;
    // M9 8.2: festgekrallte Krampen fallen ab (Gebäude frei), Fall-Bild endet
    for (const l of this.latches) if (l.alive) { l.alive = false; const s = this.sim.sockets[l.socket]; if (s && s.clamps > 0) s.clamps--; }
    for (const f of this.clampFalls) f.alive = false;
  }

  /** Treffer auf den Herzstein seit Beginn (Schaden nach Schild > 0), auch wenn er unten begrenzt wurde */
  heartHits = 0;

  /**
   * M5 QA F1: Untergrenze des Herzsteins (HP) nach einer Plünderung – gilt, solange Räuber der Welle `heartFloorWave` noch fliegen
   * oder Geschosse von ihnen unterwegs sind (0 = keine). Wird in `step` von selbst aufgehoben.
   */
  heartFloor = 0;
  heartFloorWave = -1;

  /** M5 QA F1: Bomben und Bolzen der Welle verpuffen harmlos (Ereignis 'fizzle' je Geschoss). Gibt die Zahl zurück. */
  fizzle(wave: number): number {
    let n = 0;
    for (const b of this.bombs) if (b.alive && b.wave === wave) { b.alive = false; n++; this.events.push({ kind: 'fizzle', x: b.x, y: b.y, z: b.z, bomb: true }); }
    for (const b of this.bolts) if (b.alive && b.wave === wave) { b.alive = false; n++; this.events.push({ kind: 'fizzle', x: b.x, y: b.y, z: b.z, bomb: false }); }
    return n;
  }

  /** M5 QA F1: Herzstein bis zum Abflug der Welle `wave` nicht unter `hp` (Plünderung). */
  holdHeart(wave: number, hp: number) { this.heartFloor = hp; this.heartFloorWave = wave; }

  /** Nach Timeout: alle Übrigen drehen ab und zählen nicht mehr (M3 4.1). Gibt die Zahl zurück. */
  allLeave(): number {
    let n = 0;
    for (const e of this.enemies) {
      // M9 9.2: Wächter bleiben an ihren Ringen (zählen zu keiner Welle, drehen nicht ab)
      if (!e.alive || e.countedOut || e.carrierPart || e.forgePart || e.guard >= 0) continue;
      // M9 R1: ein Segler im Sturz auf einen Kern gibt ihn auf; ein tragender behält seinen Kern (e.core) bis Entkommen/Abschuss
      if (e.type === 'soarer' && e.state !== 'carry') e.core = -1;
      // Korrekturrunde 4c (QA L6): Krampen zählen nicht als „entkommen“ (sie fliegen nur ab bzw. fallen gelöst in die Wolken)
      e.state = 'leave'; e.countedOut = true;
      if (e.type !== 'clamp') n++;
    }
    return n;
  }

  private escape(e: Enemy) {
    e.alive = false;
    if (e.type === 'soarer' && e.core >= 0) { this.cores?.lost(e.core); e.core = -1; }
    if (!e.countedOut && e.type !== 'clamp') this.events.push({ kind: 'escaped', id: e.id, type: e.type, wave: e.wave });
  }

  // ---------- Waffen der Gegner ----------

  private fireBolt(e: Enemy, tx: number, ty: number, tz: number) {
    const B = TUNING.enemies.bolt;
    const b = this.oldestOrFree(this.bolts);
    const len = B.muzzle;
    const fx = Math.cos(e.facingYaw) * Math.cos(e.facingPitch), fy = Math.sin(e.facingPitch), fz = Math.sin(e.facingYaw) * Math.cos(e.facingPitch);
    b.x = e.x + fx * len; b.y = e.y + fy * len; b.z = e.z + fz * len;
    const dx = tx - b.x, dy = ty - b.y, dz = tz - b.z, d = Math.hypot(dx, dy, dz) || 1;
    b.vx = (dx / d) * B.speed; b.vy = (dy / d) * B.speed; b.vz = (dz / d) * B.speed;
    b.life = B.life;
    b.damage = TUNING.enemies.swarmer.boltDamage * TUNING.mission.difficulty.enemyDamage;
    b.alive = true;
    b.wave = e.wave;
    b.serial = this.serial++;
    this.events.push({ kind: 'boltFired', x: b.x, y: b.y, z: b.z });
  }

  private dropBomb(e: Enemy) {
    const y = e.y - TUNING.enemies.bomb.dropOffset;
    const st = this.sim.storm;
    if (st.env > 0) {
      // M7 4.2: Bomber gleichen eine Böe, die beim Abwurf schon weht, zu gustLead aus (Wurf gegen den erwarteten Versatz ½·a·T²)
      const T = Math.sqrt(Math.max(0, 2 * (y - this.world.heartBase) / TUNING.enemies.bomb.gravity));
      const k = TUNING.enemies.bomber.gustLead * 0.5 * st.bombAccel * T;
      this.dropBombAt(e.x, y, e.z, e.vx - st.ux * k, e.vz - st.uz * k, e.wave);
      return;
    }
    this.dropBombAt(e.x, y, e.z, e.vx, e.vz, e.wave);
  }

  /** Bombe erzeugen (Bomber-Abwurf; Debug dropBomb für Hagelturm-Tests). false = Grenze maxBombs. */
  dropBombAt(x: number, y: number, z: number, vx = 0, vz = 0, wave = 0, dmgMul = 1): boolean {
    const b = this.bombs.find((q) => !q.alive);
    if (!b) return false; // Grenze maxBombs: Abwurf ausgelassen
    b.alive = true; b.x = x; b.y = y; b.z = z;
    b.vx = vx; b.vy = 0; b.vz = vz; b.age = 0; b.wave = wave; b.slag = false; b.reach = 0;
    b.damage = TUNING.enemies.bomb.damage * TUNING.mission.difficulty.enemyDamage * dmgMul;
    b.serial = this.serial++;
    // M9 4.2: über warmer Luft zeigt der Bombenkreis die längere Fallzeit
    const gm = this.sim.ember.level > 0 ? this.sim.ember.bombGravMul(x, y - this.world.heartBase, z) : 1;
    b.fallTime = Math.sqrt(Math.max(0, 2 * (b.y - this.world.heartBase) / (TUNING.enemies.bomb.gravity * gm)));
    this.events.push({ kind: 'bombDropped', x: b.x, y: b.y, z: b.z, fallTime: b.fallTime });
    return true;
  }

  /** M9 10.3: Schlacken-Zähler (geworfen, vom Hagel abgefangen, Einschläge, Schaden an Herzstein/Gebäuden) */
  readonly slagStats = { thrown: 0, shot: 0, landed: 0, damage: 0 };
  /** Messung V22: Hageltürme lassen Schlackenbrocken aus (nur Harness) */
  hailIgnoresSlag = false;
  /**
   * M9 10.3: Schlackenbrocken der Glutesse – ballistisch (Bomben-Schwerkraft, ohne Glut-Wirkung) von (x, y, z) mit (vx, vy, vz); Schaden
   * damage (Splitter reach m). Liegt im Bomben-Pool: die Bombenwache des Hagelturms fängt ihn wie eine Bombe. false = Pool voll.
   */
  throwSlag(x: number, y: number, z: number, vx: number, vy: number, vz: number, wave: number, damage: number, reach: number): boolean {
    const b = this.bombs.find((q) => !q.alive);
    if (!b) return false;
    b.alive = true; b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.age = 0; b.wave = wave; b.slag = true; b.reach = reach;
    b.damage = damage; b.serial = this.serial++; b.fallTime = 0;
    this.slagStats.thrown++;
    return true;
  }

  // ---------- Hagelturm (M4 5) ----------

  /** Salve von (ox, oy, oz) zum Zielpunkt; Zeitzünder = Flugzeit (gerade, shellSpeed). */
  fireHail(socket: number, ox: number, oy: number, oz: number, tx: number, ty: number, tz: number) {
    const H = TUNING.combat.hail;
    const sh = this.oldestOrFree(this.hailShells);
    const dx = tx - ox, dy = ty - oy, dz = tz - oz, d = Math.hypot(dx, dy, dz) || 1;
    sh.alive = true; sh.x = ox; sh.y = oy; sh.z = oz;
    sh.vx = (dx / d) * H.shellSpeed; sh.vy = (dy / d) * H.shellSpeed; sh.vz = (dz / d) * H.shellSpeed;
    sh.fuse = d / H.shellSpeed; sh.socket = socket; sh.serial = this.serial++;
    this.events.push({ kind: 'hailFired', socket, x: ox, y: oy, z: oz });
  }

  get hailShellCount() { let n = 0; for (const s of this.hailShells) if (s.alive) n++; return n; }

  /** Splitter: voller Schaden bis fullRadius, linear auf falloffMin bei burstRadius, darüber 0; Bomben im Radius platzen in der Luft. */
  private hailBurst(sh: HailShell) {
    const H = TUNING.combat.hail, R = H.burstRadius;
    sh.alive = false;
    let hits = 0, bombs = 0;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - sh.x, e.y - sh.y, e.z - sh.z);
      if (d > R) continue;
      const k = d <= H.fullRadius ? 1 : 1 - (1 - H.falloffMin) * (d - H.fullRadius) / (R - H.fullRadius);
      hits++;
      this.damageEnemy(e.id, H.damage * k * (e.type === 'bomber' ? H.bomberMul : 1), 'hail');
    }
    for (const b of this.bombs) {
      if (!b.alive || Math.hypot(b.x - sh.x, b.y - sh.y, b.z - sh.z) > R) continue;
      bombs++;
      if (b.slag) this.slagStats.shot++;
      this.events.push({ kind: 'bombIntercepted', socket: sh.socket, x: b.x, y: b.y, z: b.z, ...(b.slag ? { slag: true } : {}) });
      this.explode(b, true);
    }
    if (sh.socket >= 0 && sh.socket < this.hailBombs.length) { this.hailBombs[sh.socket] += bombs; this.hailHits[sh.socket] += hits; }
    this.events.push({ kind: 'hailBurst', socket: sh.socket, x: sh.x, y: sh.y, z: sh.z, hits, bombs });
  }

  private stepHail(h: number) {
    // M7 4.2: Hagelgeschosse treiben wie alle Geschosse
    const gs = this.sim.storm.projectileAccel * h;
    for (const sh of this.hailShells) {
      if (!sh.alive) continue;
      const dt = Math.min(h, sh.fuse);
      if (gs > 0) { sh.vx += this.sim.storm.ux * gs; sh.vz += this.sim.storm.uz * gs; }
      sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt;
      sh.fuse -= h;
      if (sh.fuse <= 1e-9) this.hailBurst(sh);
    }
  }

  /** Freier Platz im Pool, sonst der älteste (Grenze: ältester verfällt). */
  private oldestOrFree<T extends { alive: boolean; serial: number }>(pool: T[]): T {
    let oldest = pool[0];
    for (const p of pool) {
      if (!p.alive) return p;
      if (p.serial < oldest.serial) oldest = p;
    }
    return oldest;
  }

  // ---------- Spielergeschosse ----------

  /** Spielergeschoss abfeuern (Türme, Gleiter). Richtung normiert. */
  fireShot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, opts: { source: ShotSource; damage?: number; speed?: number; life?: number; gravity?: number }) {
    const T = TUNING.turret;
    const s = this.oldestOrFree(this.shots);
    const v = opts.speed ?? T.projectileSpeed;
    s.alive = true; s.x = s.px = ox; s.y = s.py = oy; s.z = s.pz = oz;
    s.vx = dx * v; s.vy = dy * v; s.vz = dz * v;
    s.life = opts.life ?? T.projectileLife;
    s.gravity = opts.gravity ?? T.projectileGravity;
    s.damage = opts.damage ?? T.damage;
    s.source = opts.source;
    s.serial = this.serial++;
    this.shotsFired++;
  }

  /**
   * Zielhilfe (M3 5.2/6.3): liegt ein Gegner (bzw. bei Bomben-fähigen Quellen auch eine Bombe) innerhalb des Kegels coneDeg
   * um dir, wird dir auf ihn (mit Vorhalt) gelenkt. dir wird überschrieben; true = gelenkt.
   */
  aimAssist(ox: number, oy: number, oz: number, dir: { x: number; y: number; z: number }, coneDeg: number, speed: number = TUNING.turret.projectileSpeed): boolean {
    const cosMax = Math.cos(coneDeg * DEG);
    let best = -1, bx = 0, by = 0, bz = 0;
    const lp = leadTmp;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      leadPoint(ox, oy, oz, e.x, e.y, e.z, e.vx, e.vy, e.vz, speed, lp);
      const dx = lp.x - ox, dy = lp.y - oy, dz = lp.z - oz, d = Math.hypot(dx, dy, dz);
      if (d < 1e-6) continue;
      const c = (dx * dir.x + dy * dir.y + dz * dir.z) / d;
      if (c >= cosMax && c > best) { best = c; bx = dx / d; by = dy / d; bz = dz / d; }
    }
    if (best < 0) return false;
    dir.x = bx; dir.y = by; dir.z = bz;
    return true;
  }

  // ---------- Schaden ----------

  /** Mittelpunkt des Ziels liegt in einer eingeschalteten, versorgten (hochgefahrenen) Kuppel → nächster deckender Pylon, sonst −1. */
  coveringPylon(x: number, z: number): number {
    let best = -1, bestD = Infinity;
    for (const s of this.sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'pylon' || !s.on || !s.powered || s.spin <= 0) continue;
      const d = Math.hypot(x - s.x, z - s.z);
      if (d <= buildingStats('pylon', s.variant!).domeRadius && d < bestD) { bestD = d; best = s.id; }
    }
    return best;
  }

  /**
   * Schaden an einem Ziel nach Kuppel-Regel (M3 5.3, M3.1 4.3): in versorgter Kuppel −60 % × Versorgung, Kosten 0,05 E je
   * abgefangenem HP über den Kreis Schild; nur der bezahlbare Teil wird gedämpft. Mehrere Kuppeln stapeln nicht.
   */
  applyDamage(target: DamageTarget, amount: number, src: DamageSource = 'debug'): { applied: number; absorbed: number } {
    if (amount <= 0) return { applied: 0, absorbed: 0 };
    const g = tmpGeo2;
    const ref: TargetRef = target.kind === 'heart' ? 'heart' : target.kind === 'glider' ? 'glider' : target.id;
    if (!this.targetGeo(ref, g)) return { applied: 0, absorbed: 0 };
    const P = TUNING.build.buildings.pylon;
    let absorbed = 0;
    // Kuppel schützt Herzstein, Gebäude und den angedockten Gleiter – nicht den fliegenden (Nachbesserung M3)
    const pylon = target.kind === 'glider' && this.glider?.airborne ? -1 : this.coveringPylon(g.x, g.z);
    if (pylon >= 0) {
      // M3.1 4.3: Dämpfung = absorb · Versorgung · Hochfahren; Kosten trägt der Kreis Schild – reicht es nicht, wird nur der
      // bezahlbare Teil gedämpft (kein Abschalten mehr)
      const a = amount * this.sim.absorbEff(this.sim.sockets[pylon]);
      const paid = this.sim.payAbsorb(a * P.absorbCost);
      absorbed = Math.min(a, paid / P.absorbCost);
      this.absorbedEnergy += paid;
      if (P.autoOffWhenEmpty && paid < a * P.absorbCost - 1e-9) this.sim.pylonOff(pylon);
    }
    let dmg = amount - absorbed;
    if (target.kind === 'heart') {
      // Review R2: Treffer auf den Herzstein zählen (auch wenn der Schaden unten begrenzt wird) – Hinterhalt plündert erst nach Treffer
      if (amount - absorbed > 1e-9) this.heartHits++;
      // außerhalb einer Welle (calm/won) zerbricht der Herzstein nie (Nachbesserung M3): Schaden höchstens bis minHpOutsideWave
      const ph = this.sim.mission.phase;
      if (ph === 'calm' || ph === 'won') dmg = Math.max(0, Math.min(dmg, this.sim.heartHp - TUNING.heart.minHpOutsideWave));
      // M5 8.2: im Hinterhalt sinkt der Herzstein nie unter plunderAt (dort plündern die Räuber statt zu siegen)
      else if (this.sim.mission.side) dmg = Math.max(0, Math.min(dmg, this.sim.heartHp - TUNING.travel.ambush.plunderAt * TUNING.heart.hp));
      // M5 QA F1: nach der Plünderung bis zum Abflug der Räuber nie unter die Plünder-Schwelle
      if (this.heartFloor > 0) dmg = Math.max(0, Math.min(dmg, this.sim.heartHp - this.heartFloor));
      this.sim.damageHeart(dmg);
    }
    else if (target.kind === 'socket') this.sim.hitSocket(target.id, dmg);
    else this.onGliderHit?.(dmg);
    const name = target.kind === 'socket' ? String(target.id) : target.kind;
    this.lastDamage = { target: name, amount: dmg, absorbed };
    this.events.push({ kind: 'damage', target, amount: dmg, absorbed, pylon: absorbed > 0 ? pylon : -1, x: g.x, y: g.y + g.h * 0.5, z: g.z, src });
    return { applied: dmg, absorbed };
  }

  /** Schaden an einem Gegner (Treffer). Gibt true zurück, wenn er dabei fällt. */
  damageEnemy(id: number, n: number, source: ShotSource | 'debug' = 'debug', at?: { x: number; y: number; z: number }): boolean {
    const e = this.get(id);
    if (!e) return false;
    // M7 8.2: Sturmhülle (Kiel × hullMul, solange ein Segelwerk steht)
    e.hp -= n * e.dmgMul;
    e.flash = TUNING.enemies.hitFlash;
    const kill = e.hp <= 1e-9;
    this.events.push({ kind: 'enemyHit', id, type: e.type, x: at?.x ?? e.x, y: at?.y ?? e.y, z: at?.z ?? e.z, source, kill });
    if (kill) this.kill(e, source);
    return kill;
  }

  /** Abschuss mit Beute (Energie wird hier gutgeschrieben, Zeitreserve-Bonus beim Aufrufer über das Ereignis). */
  killEnemy(id: number): boolean {
    const e = this.get(id);
    if (!e) return false;
    this.kill(e, 'script');
    return true;
  }

  killAll(): number {
    let n = 0;
    for (const e of this.enemies) if (e.alive) { this.kill(e, 'script'); n++; }
    return n;
  }

  private kill(e: Enemy, source: ShotSource | 'debug' | 'script') {
    e.alive = false;
    // M9 7.3: Segler mit Kern abgeschossen ⇒ der Kern sinkt an einem Ascheschirm ab
    if (e.type === 'soarer' && e.core >= 0) { this.cores?.dropped(e.core, e.x, e.y, e.z); e.core = -1; }
    if (e.type === 'clamp') this.clampStats.kills++;
    const loot = this.sim.credit(TUNING.enemies[e.type].loot);
    this.events.push({ kind: 'kill', id: e.id, type: e.type, x: e.x, y: e.y, z: e.z, source, loot, wave: e.wave });
  }

  /** Bombe explodiert: Flächenschaden an Herzstein und Gebäuden (Abstand zur Collider-Oberfläche). */
  private explode(b: Bomb, air: boolean) {
    b.alive = false;
    this.events.push({ kind: 'bombExploded', x: b.x, y: b.y, z: b.z, air, ...(b.slag ? { slag: true } : {}) });
    if (air) return;
    const g = tmpGeo;
    const src: DamageSource = b.slag ? 'slag' : 'bomb', reach = b.slag ? b.reach : 0;
    if (b.slag) this.slagStats.landed++;
    if (this.targetGeo('heart', g)) {
      const d = bombDamage(distToCylinder(b.x, b.y, b.z, g), b.damage, reach);
      if (d > 0) { const a = this.applyDamage({ kind: 'heart' }, d, src).applied; if (b.slag) this.slagStats.damage += a; }
    }
    for (const s of this.sim.sockets) {
      if (!this.targetGeo(s.id, g)) continue;
      const d = bombDamage(distToCylinder(b.x, b.y, b.z, g), b.damage, reach);
      if (d > 0) { const a = this.applyDamage({ kind: 'socket', id: s.id }, d, src).applied; if (b.slag) this.slagStats.damage += a; }
    }
    if (this.glider && this.glider.present && this.targetGeo('glider', g)) {
      const d = bombDamage(distToCylinder(b.x, b.y, b.z, g), b.damage, reach);
      if (d > 0) this.applyDamage({ kind: 'glider' }, d, src);
    }
    if (!b.slag) this.throwEmbers(b);
  }

  /**
   * M7 Stufe 3 – Funkenflug (V3 „Bomben treiben nach Lee“): Platzt eine Bombe am Boden, während eine Böe weht, trägt der Sturm
   * count Glutstücke nach Lee – fächerförmig (± spreadDeg) in dist[0]…dist[1] m (× Hüllkurve der Böe), Flugzeit flight s. Keine
   * Zufallszüge (V1: Kampf-Zufallsstrom unverändert); außerhalb einer Böe nichts.
   */
  private throwEmbers(b: Bomb) {
    const st = this.sim.storm, E = TUNING.storm.gust.embers;
    if (!(st.env >= E.minEnv) || E.count <= 0) return;
    const base = Math.atan2(st.uz, st.ux);
    for (let i = 0; i < E.count; i++) {
      const k = E.count > 1 ? i / (E.count - 1) : 0.5;
      // Fächer: abwechselnd links/rechts, je Bombe um einen Bruchteil versetzt (serial), weit und nah gemischt
      const a = base + (k * 2 - 1) * E.spreadDeg * DEG + (((b.serial * 7 + i * 3) % 5) - 2) * E.jitterDeg * DEG;
      const d = (E.dist[0] + (E.dist[1] - E.dist[0]) * ((i * 2 + b.serial) % E.count) / Math.max(1, E.count - 1)) * st.env;
      const tx = b.x + Math.cos(a) * d, tz = b.z + Math.sin(a) * d;
      const gy = this.world.groundAt(tx, tz);
      const e = this.embers.find((q) => !q.alive);
      if (!e) return;
      e.alive = true; e.x = b.x; e.y = b.y; e.z = b.z; e.tx = tx; e.tz = tz; e.ty = gy ?? b.y - 30;
      e.t = 0; e.time = E.flight; e.wave = b.wave;
      this.events.push({ kind: 'emberThrown', x: e.x, y: e.y, z: e.z, tx: e.tx, ty: e.ty, tz: e.tz, time: e.time });
    }
  }

  /** Funkenflug landen: Schaden an Gebäuden, deren Collider höchstens radius m entfernt ist (Kuppeln dämpfen wie immer). */
  private stepEmbers(h: number) {
    const E = TUNING.storm.gust.embers, g = tmpGeo;
    for (const e of this.embers) {
      if (!e.alive) continue;
      e.t += h;
      if (e.t < e.time - 1e-9) continue;
      e.alive = false;
      let hit = false;
      if (this.world.groundAt(e.tx, e.tz) !== null) {
        for (const s of this.sim.sockets) {
          if (!this.targetGeo(s.id, g)) continue;
          if (Math.max(0, Math.hypot(e.tx - g.x, e.tz - g.z) - g.r) > E.radius) continue;
          hit = true;
          this.applyDamage({ kind: 'socket', id: s.id }, E.damage * TUNING.mission.difficulty.enemyDamage, 'ember');
        }
      }
      this.events.push({ kind: 'emberLand', x: e.tx, y: e.ty, z: e.tz, hit });
    }
  }

  /**
   * Durchtritt durch eine Kuppel (M3 5.3, nur Bild/Klang): Geschoss von a nach b tritt in die Halbellipsoid-Kuppel eines
   * eingeschalteten, versorgten Pylons ein → Ereignis 'domePass' an der Eintrittsstelle (genähert: b auf die Hülle projiziert).
   */
  private domeCross(ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
    const P = TUNING.build.buildings.pylon;
    for (const s of this.sim.sockets) {
      if (s.state !== 'ready' || s.type !== 'pylon' || !s.on || !s.powered) continue;
      const R = buildingStats('pylon', s.variant!).domeRadius, Ry = R * P.domeHeight, y0 = this.world.socketBase(s.id);
      if (by < y0) continue;
      const ex = (bx - s.x) / R, ey = (by - y0) / Ry, ez = (bz - s.z) / R;
      const inB = ex * ex + ey * ey + ez * ez;
      if (inB >= 1) continue;
      const fx = (ax - s.x) / R, fy = (ay - y0) / Ry, fz = (az - s.z) / R;
      if (fx * fx + fy * fy + fz * fz < 1) continue;
      const k = 1 / Math.sqrt(Math.max(1e-9, inB));
      this.events.push({ kind: 'domePass', pylon: s.id, x: s.x + ex * k * R, y: y0 + ey * k * Ry, z: s.z + ez * k * R });
      return;
    }
  }

  // ---------- M7 Blitze und Blitzfänger ----------

  /** Höhe eines Sockels als Blitzziel (Collider-Höhe; Baustelle zählt wie fertig), 0 = kein Ziel */
  private strikeHeight(id: number): number {
    const s = this.sim.sockets[id];
    if ((s.state !== 'ready' && s.state !== 'building') || !s.type) return 0;
    return TUNING.build.buildings[s.type].collider.height;
  }

  /** Fangradien der fertigen Blitzfänger in rodSpots (r = 0: kein Mast) */
  private updateRods() {
    for (const s of this.sim.sockets) {
      const q = this.rodSpots[s.id];
      q.x = s.x; q.z = s.z;
      q.r = s.state === 'ready' && s.type === 'lightningRod' && s.clamps === 0 ? rodRadius(s.variant!) : 0;
    }
  }

  /**
   * Zielwahl (4.3 Schritte 1–2): mit groundShare freier Boden (≥ groundClear von Figur, Herzstein, Sockeln), sonst ein Gebäude nach
   * Höhe; liegt es im Fangradius eines Masts, schlägt der Blitz dort ein (nächster Mast). Nie Herzstein, nie Figur. groundOnly: die
   * ersten Einschläge einer Zelle. false = kein Ziel (Blitz fällt aus).
   */
  pickStrike(out: StrikeTarget, groundOnly: boolean, r: () => number): boolean {
    const S = TUNING.storm.strike;
    const wantGround = groundOnly || r() < S.groundShare;
    let ok = false;
    if (wantGround) ok = this.pickGround(out, r);
    if (!ok && !groundOnly) ok = this.pickBuilding(out, r);
    if (!ok && !wantGround) ok = this.pickGround(out, r);
    if (ok) this.events.push({ kind: 'strikeWarn', target: out.kind, socket: out.socket, from: out.from, x: out.x, y: out.y, z: out.z });
    return ok;
  }

  private pickGround(out: StrikeTarget, r: () => number): boolean {
    const S = TUNING.storm.strike, B = TUNING.build;
    for (let k = 0; k < 16; k++) {
      const a = r() * Math.PI * 2, d = S.groundR[0] + (S.groundR[1] - S.groundR[0]) * Math.sqrt(r());
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.hypot(x, z) < TUNING.heart.radius + S.groundClear) continue;
      const p = this.player;
      if (p && Math.hypot(x - p.x, z - p.z) < S.groundClear) continue;
      let near = false;
      for (const s of this.sim.sockets) if (Math.hypot(x - s.x, z - s.z) < B.socketRadius + S.groundClear) { near = true; break; }
      if (near) continue;
      const y = this.world.groundAt(x, z);
      if (y === null) continue;
      out.kind = 'ground'; out.x = x; out.z = z; out.y = y; out.socket = -1; out.from = -1;
      return true;
    }
    return false;
  }

  private pickBuilding(out: StrikeTarget, r: () => number): boolean {
    for (let i = 0; i < this.heights.length; i++) this.heights[i] = this.strikeHeight(i);
    const id = pickWeighted(this.heights, r());
    if (id < 0) return false;
    this.updateRods();
    const s = this.sim.sockets[id];
    const rod = redirectToRod(s.x, s.z, this.rodSpots, TUNING.storm.strike.rodEdge ? TUNING.build.buildings[s.type!].collider.radius : 0);
    const t = rod >= 0 ? rod : id;
    out.kind = rod >= 0 ? 'rod' : 'building'; out.socket = t; out.from = id;
    out.x = this.sim.sockets[t].x; out.z = this.sim.sockets[t].z; out.y = this.world.socketBase(t) + TUNING.build.socketHeight;
    return true;
  }

  /**
   * M7 8.2 Blitzruf des Sturmträgers: ein Gebäude nach Höhe (wie 4.3), ohne die Gebäude in `exclude` (ursprüngliche Ziele der
   * übrigen Blitzmale dieses Rufs), mit Umlenken auf Masten. Meldet das Blitzmal mit seiner Warnzeit. false = kein Gebäude.
   */
  pickCallStrike(out: StrikeTarget, r: () => number, exclude: readonly number[], nEx: number, warn: number): boolean {
    for (let i = 0; i < this.heights.length; i++) this.heights[i] = this.strikeHeight(i);
    for (let k = 0; k < nEx; k++) if (exclude[k] >= 0 && exclude[k] < this.heights.length) this.heights[exclude[k]] = 0;
    const id = pickWeighted(this.heights, r());
    if (id < 0) return false;
    this.updateRods();
    const s = this.sim.sockets[id];
    const rod = redirectToRod(s.x, s.z, this.rodSpots, TUNING.storm.strike.rodEdge ? TUNING.build.buildings[s.type!].collider.radius : 0);
    const t = rod >= 0 ? rod : id;
    out.kind = rod >= 0 ? 'rod' : 'building'; out.socket = t; out.from = id;
    out.x = this.sim.sockets[t].x; out.z = this.sim.sockets[t].z; out.y = this.world.socketBase(t) + TUNING.build.socketHeight;
    this.events.push({ kind: 'strikeWarn', target: out.kind, socket: out.socket, from: out.from, x: out.x, y: out.y, z: out.z, warn });
    return true;
  }

  /** Einschlag (4.3 Schritt 4): Schaden × Härte (Kuppeln dämpfen), Mast lädt, Figur nah ⇒ Schubs. */
  strikeImpact(t: StrikeTarget, mul: number) {
    const S = TUNING.storm.strike, st = this.strikeStats;
    let damage = 0, top = t.y;
    if (t.kind === 'building' || t.kind === 'rod') {
      st.buildingAimed++;
      const s = this.sim.sockets[t.socket];
      const alive = s && (s.state === 'ready' || s.state === 'building') && !!s.type;
      if (alive) top = t.y + TUNING.build.buildings[s.type!].collider.height;
      if (t.kind === 'rod' && alive && s.type === 'lightningRod' && s.state === 'ready') {
        st.rod++; st.caught++;
        const res = this.sim.catchStrike(t.socket);
        if (res === 'overflow') st.overflow++;
        this.events.push({ kind: 'rodCharge', socket: t.socket, overflow: res === 'overflow', energy: res === 'overflow' ? TUNING.combat.rod.overflowE : 0, x: t.x, y: top, z: t.z });
      } else if (alive) {
        st.building++;
        damage = S.damage * mul;
        st.damage += this.applyDamage({ kind: 'socket', id: t.socket }, damage, 'strike').applied;
      } else st.ground++;
    } else st.ground++;
    const p = this.player;
    let nudge = false, nx = 0, nz = 0;
    if (p) {
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz);
      if (d < S.nudgeRadius) { nudge = true; st.nudges++; nx = d > 1e-6 ? dx / d : 1; nz = d > 1e-6 ? dz / d : 0; }
    }
    this.events.push({ kind: 'strike', target: t.kind, socket: t.socket, from: t.from, x: t.x, y: t.y, z: t.z, top, damage, nudge, nx, nz });
  }

  /**
   * Ladungen verteilen (5.3): nach dem Vorrang (nicht während switchDelay nach einem Wechsel). Abwehr ⇒ Kettenblitz, wenn ein
   * Gegner ≤ range; Schild ⇒ Funkenkuppel, wenn ein Gegner lebt und eine Kuppel an ist; Wartung bzw. außerhalb des Kampfs ⇒ +E.
   */
  private stepRods() {
    const sim = this.sim;
    if (sim.rodHold > 0) return;
    const R = TUNING.combat.rod;
    for (const s of sim.sockets) {
      if (s.charges <= 0 || s.state !== 'ready' || s.type !== 'lightningRod' || s.clamps > 0) continue;
      const top = this.world.socketBase(s.id) + TUNING.build.socketHeight + TUNING.build.buildings.lightningRod.collider.height;
      // M7 7.2: in Mission 4 folgen Ladungen auch in der Ruhe dem Vorrang (Wartung = Funke, sonst bleiben sie im Mast)
      const lantern = this.sparkSink?.accepts() ?? false;
      const pr = sim.inCombat || lantern ? sim.priority : 'maintenance';
      if (pr === 'maintenance' && lantern) {
        while (s.charges > 0 && this.sparkSink!.accepts()) {
          s.charges--;
          this.sparkSink!.add(s.id);
          this.strikeStats.sparks++;
          // Kap. 26 (a): Funke im Kampf ⇒ Ladungsbindung (Vorrang bleibt chargeBind s auf Wartung)
          if (sim.inCombat) sim.chargeBind = TUNING.missions.m4.chargeBind;
          this.events.push({ kind: 'lanternSpark', socket: s.id, x: s.x, y: top, z: s.z });
        }
        if (s.charges <= 0) continue;
      }
      if (pr === 'maintenance') {
        while (s.charges > 0) {
          s.charges--;
          const got = sim.credit(R.maintenanceE);
          this.strikeStats.energy += got;
          this.events.push({ kind: 'rodEnergy', socket: s.id, energy: got, x: s.x, y: top, z: s.z });
        }
      } else if (pr === 'defense') {
        const n = chainTargets(s.x, top, s.z, this.enemies, this.chainIdx);
        if (n === 0) continue;
        s.charges--;
        const pts: number[] = [s.x, top, s.z];
        let kills = 0;
        for (let k = 0; k < n; k++) {
          const e = this.enemies[this.chainIdx[k]];
          pts.push(e.x, e.y, e.z);
          const d = chainHitDamage(k, e);
          this.strikeStats.chainDamage += Math.min(d, Math.max(0, e.hp));
          if (this.damageEnemy(e.id, d, 'chain')) kills++;
        }
        this.strikeStats.chains++; this.strikeStats.chainKills += kills;
        this.events.push({ kind: 'chain', socket: s.id, pts, hits: n });
      } else {
        if (sim.sparkDome > 0 || !sim.hasActiveDome() || this.count() === 0) continue;
        s.charges--;
        sim.sparkDome = R.shieldBurst.time;
        this.strikeStats.domes++;
        this.events.push({ kind: 'sparkDome', socket: s.id, time: R.shieldBurst.time, x: s.x, y: top, z: s.z });
      }
    }
  }

  // ---------- Schritt ----------

  step(h: number) {
    // Gegner
    if (this.aiEnabled) {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        e.age += h;
        e.flash = Math.max(0, e.flash - h);
        // M7 8.2: Teile des Sturmträgers bewegt carrier.ts
        if (e.carrierPart || e.forgePart) continue;
        if (e.type === 'swarmer') stepSwarmer(e, h, this.ctx);
        else if (e.type === 'soarer') this.stepSoarerOne(e, h);
        else if (e.type === 'clamp') stepClamp(e, h, this.clampCtx);
        else stepBomber(e, h, this.ctx);
        if (e.alive && Math.hypot(e.x, e.z) > TUNING.enemies.despawnRange) this.escape(e);
      }
    } else {
      for (const e of this.enemies) if (e.alive) { e.flash = Math.max(0, e.flash - h); e.vx = e.vy = e.vz = 0; }
    }
    this.stepBolts(h);
    this.stepBombs(h);
    this.stepShots(h);
    this.stepHail(h);
    this.stepEmbers(h);
    this.stepDarts(h);
    this.stepLatches(h);
    this.stepRods();
    // M5 QA F1: Untergrenze nach der Plünderung endet, sobald die Räuber fort und ihre Geschosse weg sind
    if (this.heartFloor > 0 && this.count(this.heartFloorWave) === 0 && this.projectiles(this.heartFloorWave) === 0) { this.heartFloor = 0; this.heartFloorWave = -1; }
  }

  private stepBolts(h: number) {
    const g = tmpGeo;
    // M7 4.2: Böe versetzt auch feindliche Geschosse (Geschwindigkeitszuwachs dieses Schritts; 0 außerhalb des Sturms)
    const gp = this.sim.storm.projectileAccel * h;
    for (const b of this.bolts) {
      if (!b.alive) continue;
      const ax = b.x, ay = b.y, az = b.z;
      if (gp > 0) { b.vx += this.sim.storm.ux * gp; b.vz += this.sim.storm.uz * gp; }
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      b.life -= h;
      this.domeCross(ax, ay, az, b.x, b.y, b.z);
      let hit: DamageTarget | null = null;
      if (this.targetGeo('heart', g) && segmentCylinder(ax, ay, az, b.x, b.y, b.z, g)) hit = { kind: 'heart' };
      if (!hit) {
        for (const s of this.sim.sockets) {
          if (this.targetGeo(s.id, g) && segmentCylinder(ax, ay, az, b.x, b.y, b.z, g)) { hit = { kind: 'socket', id: s.id }; break; }
        }
      }
      if (!hit && this.glider && this.glider.present) {
        const gl = this.glider;
        if (segmentSphere(ax, ay, az, b.x, b.y, b.z, gl.x, gl.y, gl.z, TUNING.glider.hitRadius) >= 0) hit = { kind: 'glider' };
      }
      if (hit) {
        b.alive = false;
        this.applyDamage(hit, b.damage, 'bolt');
        this.events.push({ kind: 'boltImpact', x: b.x, y: b.y, z: b.z });
        continue;
      }
      const gr = this.world.groundAt(b.x, b.z);
      if ((gr !== null && b.y <= gr) || b.life <= 0) {
        if (gr !== null && b.y <= gr) this.events.push({ kind: 'boltImpact', x: b.x, y: b.y, z: b.z });
        b.alive = false;
      }
    }
  }

  /** M9 4.3: Bomben, die ein Steigstoß zurückgeworfen hat (Zähler) */
  bombKicks = 0;
  private stepBombs(h: number) {
    const B = TUNING.enemies.bomb;
    const g = tmpGeo;
    // M7 4.2: Bomben treiben nach Lee (× bombMul)
    const gb = this.sim.storm.bombAccel * h;
    for (const b of this.bombs) {
      if (!b.alive) continue;
      // M9 4.2: über warmer Luft (innerhalb des Säulenrands) fällt die Bombe langsamer – nur im Glutriff (Stufe ≥ 1, sonst bitgleich)
      if (this.sim.ember.level > 0 && !b.slag) {
        // M9 4.3: Steigstoß setzt ein – die Glut wirft die Bombe zurück (+bombKick m/s, einmal je Stoß)
        if (this.sim.ember.kicked(b.x, b.y - this.world.heartBase, b.z)) { b.vy += TUNING.ember.pulse.bombKick; this.bombKicks++; }
        b.vy -= B.gravity * this.sim.ember.bombGravMul(b.x, b.y - this.world.heartBase, b.z) * h;
      } else b.vy -= B.gravity * h;
      if (gb > 0) { b.vx += this.sim.storm.ux * gb; b.vz += this.sim.storm.uz * gb; }
      const ax = b.x, ay = b.y, az = b.z;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      b.age += h;
      this.domeCross(ax, ay, az, b.x, b.y, b.z);
      // Herzstein / Gebäude / Gelände
      if (this.targetGeo('heart', g) && distToCylinder(b.x, b.y, b.z, g) <= B.radius) { this.explode(b, false); continue; }
      let boom = false;
      for (const s of this.sim.sockets) {
        if (this.targetGeo(s.id, g) && distToCylinder(b.x, b.y, b.z, g) <= B.radius) { boom = true; break; }
      }
      if (!boom) {
        const gr = this.world.groundAt(b.x, b.z);
        boom = gr !== null && b.y - B.radius <= gr;
      }
      if (boom) { this.explode(b, false); continue; }
      if (b.y < B.killY) b.alive = false;
    }
  }

  private stepShots(h: number) {
    const B = TUNING.enemies.bomb, S = TUNING.enemies.swarmer;
    // M7 4.2: eigene Geschosse (Turm, Automatik, Gleiter-MG) werden ebenso versetzt
    // Lead-Entscheidung V2: Turmgeschosse (bemannt, Automatik) treiben × turretShotMul stärker als Gleiter-MG
    const st = this.sim.storm, gs = st.projectileAccel * h, gt = st.turretShotAccel * h;
    for (const s of this.shots) {
      if (!s.alive) continue;
      s.px = s.x; s.py = s.y; s.pz = s.z;
      s.vy -= s.gravity * h;
      const g = s.source === 'manned' || s.source === 'auto' ? gt : gs;
      if (g > 0) { s.vx += st.ux * g; s.vz += st.uz * g; }
      s.x += s.vx * h; s.y += s.vy * h; s.z += s.vz * h;
      s.life -= h;
      // nächster Treffer entlang des Segments
      let bestT = 2, bestE: Enemy | null = null, bestBomb: Bomb | null = null;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        const t = segmentSphere(s.px, s.py, s.pz, s.x, s.y, s.z, e.x, e.y, e.z, enemyHitRadius(e));
        if (t >= 0 && t < bestT) { bestT = t; bestE = e; }
        // Schwärmer bemerken Geschosse in der Nähe (Ausweichschwenk, M3 3.2)
        if (e.type === 'swarmer' && segmentSphere(s.px, s.py, s.pz, s.x, s.y, s.z, e.x, e.y, e.z, S.threatRadius) >= 0) e.threat = S.threatMemory;
      }
      // Bomben: nur bemannte Türme und Gleiter (Automaten zielen nie auf Bomben, M3 3.2)
      if (s.source !== 'auto') {
        for (const b of this.bombs) {
          if (!b.alive) continue;
          const t = segmentSphere(s.px, s.py, s.pz, s.x, s.y, s.z, b.x, b.y, b.z, B.radius);
          if (t >= 0 && t < bestT) { bestT = t; bestBomb = b; bestE = null; }
        }
      }
      if (bestBomb) { s.alive = false; this.explode(bestBomb, true); continue; }
      if (bestE) {
        s.alive = false;
        const t = bestT;
        hitAt.x = s.px + (s.x - s.px) * t; hitAt.y = s.py + (s.y - s.py) * t; hitAt.z = s.pz + (s.z - s.pz) * t;
        this.damageEnemy(bestE.id, s.damage, s.source, hitAt);
        continue;
      }
      if (this.extraHit && this.extraHit(s.px, s.py, s.pz, s.x, s.y, s.z)) { s.alive = false; continue; }
      if (s.life <= 0) s.alive = false;
    }
  }
}

/** M7 8.2: Trefferkugel eines Gegners (Teile des Sturmträgers je Teil) */
export function enemyHitRadius(e: Pick<Enemy, 'type' | 'carrierPart' | 'forgePart' | 'tumble' | 'state'>): number {
  if (e.carrierPart) return TUNING.enemies.carrier.parts[e.carrierPart].r;
  if (e.forgePart) return TUNING.enemies.forge.parts[e.forgePart].r;
  // M9 V10: Sturz in Pfeilform – angelegte Schwinge
  if (e.type === 'soarer' && e.state === 'dive') return TUNING.enemies.soarer.hitRadius * TUNING.enemies.soarer.diveHitMul;
  // M9 7.2: taumelnder Segler – Trefferkugel × tumbleHitMul
  if (e.type === 'soarer' && e.tumble > 0) return TUNING.enemies.soarer.hitRadius * TUNING.ember.pulse.tumbleHitMul;
  return TUNING.enemies[e.type].hitRadius;
}

const leadTmp = { x: 0, y: 0, z: 0, t: 0 };
const hitAt = { x: 0, y: 0, z: 0 };
