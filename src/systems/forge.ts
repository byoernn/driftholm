import { TUNING, type ForgePart } from '../config/tuning';
import { DEG } from '../core/math';
import type { BaseSim } from './base';
import type { CombatSim } from './combat';
import type { Enemy } from './enemies';
import { mulberry32 } from './voyage';

/**
 * M9 10 – Glutesse (docs/specs/M9-glutriff.md 10.2–10.5). DOM-frei, vom Spiel und vom Balance-Harness gemeinsam genutzt (wie
 * carrier.ts). Die Esse steht still tief unter der Insel und atmet in einem festen Takt (Zyklus cycleBars Takte: Glühen, Vorwarnung,
 * Atmen). Ihre Trefferteile (vier Blasebälge, Kaltherd) liegen als Gegner vom Typ 'forge' im Pool – Bälge nur im Atemfenster, der Herd
 * erst in Phase 3. Schlackenbögen fliegen als Bomben mit Flag `slag` (Hagelturm-Bombenwache fängt sie), Segler steigen aus den Schloten.
 * Begleitung und Krampen-Trauben meldet sie als Ereignis; die Mission legt sie in den Spawn-Plan. Zufall aus eigenem Strom (Reise-Seed),
 * keine Allokation je Schritt.
 */
export const FORGE_PARTS: readonly ForgePart[] = ['bN', 'bE', 'bS', 'bW', 'core'];
export const BELLOWS: readonly ForgePart[] = ['bN', 'bE', 'bS', 'bW'];
/** M9 10: Wegpunkt der Mission 10 (Essengrund) */
export const FORGE_NODE = 'N';

/** Gespeicherter Stand (15.1): Phase, Teil-HP, abgelaufene Atemfenster (Ermüdung), schon gestiegene Meter */
export interface ForgeData { phase: 2 | 3; hp: Record<ForgePart, number>; breaths: number; rise: number; /** QA N2: Kampfzeit gegen die Esse bis zum Stand (s, Epilog-Statistik) */ time?: number }

export type ForgeBreath = 'glow' | 'warn' | 'breathe';
/** deep = Phase 2 unten, rising = Aufstieg (Phase 3), open = Phase 3 neben der Insel, cool = Erkalten und Sinken */
export type ForgeState = 'off' | 'deep' | 'rising' | 'open' | 'cool' | 'gone';

export type ForgeEvent =
  | { kind: 'forgeAppear' }
  | { kind: 'breathWarn' }
  | { kind: 'breathe'; n: number }
  | { kind: 'glow'; cycle: number }
  | { kind: 'bellowsDown'; part: ForgePart; x: number; y: number; z: number; energy: number }
  | { kind: 'forgePhase'; phase: 3 }
  | { kind: 'forgeOpen' }
  | { kind: 'slagWarn'; i: number; x: number; y: number; z: number; socket: number }
  | { kind: 'slagThrow'; n: number }
  | { kind: 'soarers'; n: number }
  | { kind: 'escort'; cycle: number; swarmers: number; bombers: number; clusters: number; dir: number }
  | { kind: 'tire'; rise: number }
  | { kind: 'forgeDown'; x: number; y: number; z: number }
  | { kind: 'forgeGone' };

const F = () => TUNING.enemies.forge;

/** Taktlänge (s) */
export const forgeBar = () => (60 / F().bpm) * F().beatsPerBar;
/** Zyklus (s), Glühen inkl. Vorwarnung (s), Beginn der Vorwarnung (s ab Zyklusbeginn) */
export const forgeCycle = () => F().cycleBars * forgeBar();
export const forgeGlowTime = () => F().glowBars * forgeBar();
export const forgeWarnAt = () => (F().glowBars - F().warnBars) * forgeBar();

/** Teil-HP-Höchstwerte bei Härte hpMul */
export function forgePartMax(part: ForgePart, hpMul: number = TUNING.missions.m10.hpMul): number {
  return F().parts[part].hp * TUNING.mission.difficulty.enemyHp * hpMul;
}
export function freshForgeData(hpMul: number = TUNING.missions.m10.hpMul): ForgeData {
  return { phase: 2, hp: { bN: forgePartMax('bN', hpMul), bE: forgePartMax('bE', hpMul), bS: forgePartMax('bS', hpMul), bW: forgePartMax('bW', hpMul), core: forgePartMax('core', hpMul) }, breaths: 0, rise: 0 };
}
/** Höchste Steigung durch Ermüdung (m) */
export const forgeRiseMax = () => Math.max(0, F().tireMax - F().top);

/** Richtung der Esse (Polarwinkel, Grad) aus dem Reise-Seed: gleichmäßig, aber nie ± dockClearDeg um Ankerplatz und Steg */
export function forgeDir(seed: number): number {
  const r = mulberry32((seed ^ 0x0f0e55e5) >>> 0);
  const clear = F().dockClearDeg, avoid = [TUNING.travel.dock.angleDeg, TUNING.glider.padAngleDeg];
  for (let k = 0; k < 32; k++) {
    const a = r() * 360;
    if (avoid.every((b) => Math.abs((((a - b) % 360) + 540) % 360 - 180) >= clear)) return a;
  }
  return (TUNING.travel.dock.angleDeg + 90) % 360;
}

/** Hülle (Glocke): Radius in Höhe y relativ zur Oberkante (0 oben … −height unten); außerhalb 0 */
export function hullRadius(dy: number): number {
  const C = F();
  if (dy > 0 || dy < -C.height) return 0;
  const k = -dy / C.height;
  return C.hullTop + (C.hullBottom - C.hullTop) * k;
}

export class Forge {
  state: ForgeState = 'off';
  phase: 0 | 2 | 3 = 0;
  /** Mittelpunkt (waagrecht) und Oberkante (Welt-y) */
  x = 0; z = 0; top = 0;
  /** Richtung (rad) von der Heimatmitte */
  dir = 0;
  breath: ForgeBreath = 'glow';
  /** Zeit im laufenden Zyklus (s), abgeschlossene Zyklen */
  ct = 0; cycle = 0;
  /** abgelaufene Atemfenster (Ermüdung) und schon gestiegene Meter */
  breaths = 0; rise = 0;
  readonly ids: Record<ForgePart, number> = { bN: -1, bE: -1, bS: -1, bW: -1, core: -1 };
  readonly hp: Record<ForgePart, number> = { bN: 0, bE: 0, bS: 0, bW: 0, core: 0 };
  readonly max: Record<ForgePart, number> = { bN: 1, bE: 1, bS: 1, bW: 1, core: 1 };
  readonly down: Record<ForgePart, boolean> = { bN: false, bE: false, bS: false, bW: false, core: false };
  /** Schlacke: nächster Bogen (s) */
  nextSlag = 0;
  /** Phase 3: nächste Segler/Trauben (s); Aufstieg (s seit Beginn); Erkalten (s) */
  nextSoarP3 = 0; nextClampP3 = 0; riseT = 0; coolT = 0;
  /** Aufstieg: Start-Lage */
  private rx0 = 0; private rz0 = 0; private rt0 = 0;
  /** Zähler (Harness, Tests, Debug) */
  slagThrown = 0; soarersOut = 0; deflects = 0;
  readonly bellowsOrder: ForgePart[] = [];
  /** Zeiten (Simulationszeit seit begin): Beginn der Atemfenster, Phase 3, Sieg (höchstens 64 Einträge, Harness/Tests) */
  readonly breathStarts: number[] = [];
  /** Herd im Aufstieg aus der Schale in die Mündung gehoben: 0 (am Schalengrund) … 1 (Mündung) */
  coreLift = 0;
  t = 0; p3At = -1; downAt = -1;
  events: ForgeEvent[] = [];
  /** Zielpunkte des laufenden Bogens (Welt) und ihr Sockel (−1 = Boden) */
  readonly slagPts = new Float32Array(16 * 3);
  private readonly slagSock = new Int32Array(16);
  private wave = 0;
  private escortHp = 1;
  private rng: () => number = mulberry32(11);

  constructor(private sim: BaseSim, private combat: CombatSim) {}

  get active(): boolean { return this.state !== 'off' && this.state !== 'gone'; }
  get alive(): boolean { return this.active && this.state !== 'cool'; }
  get bellowsUp(): number { let n = 0; for (const p of BELLOWS) if (!this.down[p]) n++; return n; }
  /** Teil im Pool (offen) oder null */
  part(p: ForgePart): Enemy | null { return this.ids[p] >= 0 ? this.combat.get(this.ids[p]) : null; }
  /** Teil offen (verwundbar)? */
  isOpen(p: ForgePart): boolean { return this.ids[p] >= 0; }
  /** Takt im Zyklus (0-basiert) */
  get bar(): number { return Math.floor(this.ct / forgeBar() + 1e-9); }
  /**
   * Glühen in Takten des laufenden Zyklus – beim Zyklusbeginn eingefroren (Lead-Entscheidung Korrekturrunde: das Taktraster hat Vorrang):
   * je zerstörtem Balg bellowsGlowCutBars Takte kürzer, nie kürzer als Vorwarnung + 1 Takt. Ein Balg, der im Atmen fällt, verkürzt erst
   * den nächsten Zyklus.
   */
  glowBarsNow: number = F().glowBars;
  private freezeGlow() {
    const C = F();
    this.glowBarsNow = Math.max(C.warnBars + 1, C.glowBars - C.bellowsGlowCutBars * (BELLOWS.length - this.bellowsUp));
  }
  /** Glühen in s (Zyklus, eingefroren) */
  glowLen(): number { return this.glowBarsNow * forgeBar(); }
  cycleLen(): number { return this.glowLen() + (forgeCycle() - forgeGlowTime()); }
  /** Füllstand des Atem-Bogens 0..1 (Glühen füllt, Atmen leert) */
  get breathFill(): number {
    const g = this.glowLen();
    return this.ct < g ? this.ct / g : 1 - (this.ct - g) / Math.max(1e-6, this.cycleLen() - g);
  }

  data(): ForgeData {
    return { phase: this.phase === 3 ? 3 : 2, hp: { bN: this.hp.bN, bE: this.hp.bE, bS: this.hp.bS, bW: this.hp.bW, core: this.hp.core }, breaths: this.breaths, rise: this.rise };
  }

  reset() {
    for (const p of FORGE_PARTS) { this.removePart(p); this.down[p] = false; }
    this.state = 'off'; this.phase = 0; this.events.length = 0; this.bellowsOrder.length = 0; this.breathStarts.length = 0;
    this.combat.reserve = 0;
    this.slagThrown = 0; this.soarersOut = 0; this.deflects = 0; this.t = 0; this.p3At = -1; this.downAt = -1;
    this.cycle = 0; this.ct = 0; this.breath = 'glow'; this.coreLift = 0; this.glowBarsNow = F().glowBars;
  }

  /**
   * Phase 2 beginnt (bzw. Phase 3 aus dem Checkpoint): Lage aus dem Seed, Teil-HP aus d (null = frisch, Härte hpMul), wave = Welle der
   * Teile und Begleitung, escortHp = Härte der Begleitung. Phase 2 beginnt mit „Glühen“, Takt 0 (15.1).
   */
  begin(d: ForgeData | null, hpMul: number, wave: number, escortHp: number, seed: number) {
    this.reset();
    const C = F();
    this.wave = wave; this.escortHp = escortHp;
    this.rng = mulberry32((seed ^ 0x0e55e0f1) >>> 0);
    for (const p of FORGE_PARTS) { this.max[p] = forgePartMax(p, hpMul); this.hp[p] = Math.min(this.max[p], d ? d.hp[p] : this.max[p]); }
    for (const p of BELLOWS) this.down[p] = this.hp[p] <= 1e-9;
    this.breaths = d ? Math.max(0, Math.floor(d.breaths)) : 0;
    this.rise = d ? Math.max(0, Math.min(forgeRiseMax(), d.rise)) : 0;
    this.dir = forgeDir(seed) * DEG;
    const base = this.combat.world.heartBase;
    this.x = Math.cos(this.dir) * C.dist; this.z = Math.sin(this.dir) * C.dist;
    this.top = base + C.top + this.rise;
    this.ct = 0; this.cycle = 0; this.breath = 'glow';
    this.nextSlag = C.slag.first;
    if (this.bellowsUp === 0) {
      // Checkpoint Phase 3 (bzw. Stand ohne Bälge – Review 4: Phase 3 erzwingen): gleich neben der Insel, Herd offen
      this.phase = 3; this.state = 'open'; this.coreLift = 1;
      this.x = Math.cos(this.dir) * C.riseDist; this.z = Math.sin(this.dir) * C.riseDist; this.top = base + C.riseTop;
      this.openP3();
    } else {
      this.phase = 2; this.state = 'deep';
      this.freezeGlow();
      this.events.push({ kind: 'glow', cycle: 0 });
      this.escort();
    }
    this.updateReserve();
    this.placeParts();
    this.events.push({ kind: 'forgeAppear' });
  }

  /** Lage eines Teils (auch wenn es nicht im Pool ist) nach out */
  partPos(p: ForgePart, out: { x: number; y: number; z: number }) {
    const C = F(), o = C.parts[p], a = o.deg * DEG;
    // Kaltherd: am Schalengrund, im Aufstieg in die Mündung gehoben (Phase 3 in Sicht der Inseltürme)
    const up = p === 'core' ? o.up + (C.coreOpenUp - o.up) * this.coreLift : o.up;
    out.x = this.x + Math.cos(a) * o.ring; out.z = this.z + Math.sin(a) * o.ring; out.y = this.top + up;
    return out;
  }
  /** Lage der Schlot-Mündung i (0..2) nach out */
  chimneyPos(i: number, out: { x: number; y: number; z: number }) {
    const C = F(), a = Math.PI + (i - 1) * (2 * Math.PI / 3);
    out.x = this.x + Math.cos(a) * C.chimneyRing; out.z = this.z + Math.sin(a) * C.chimneyRing; out.y = this.top + C.chimneyUp;
    return out;
  }

  private spawnPart(p: ForgePart) {
    if (this.ids[p] >= 0 || this.down[p]) return;
    this.partPos(p, tmpP);
    const id = this.combat.spawn('forge', tmpP.x, tmpP.y, tmpP.z, { wave: this.wave, target: 'heart' });
    if (id < 0) return;
    const e = this.combat.get(id)!;
    e.forgePart = p;
    e.maxHp = this.max[p]; e.hp = this.hp[p];
    e.state = 'circle';
    this.ids[p] = id;
  }
  private removePart(p: ForgePart) {
    const e = this.part(p);
    if (e) { this.hp[p] = Math.max(0, e.hp); e.alive = false; }
    this.ids[p] = -1;
  }
  /** 10.2: poolSlots Plätze, solange die Esse lebt (offene Teile belegen ihren Platz selbst) */
  private updateReserve() {
    let n = 0;
    for (const p of FORGE_PARTS) if (this.ids[p] >= 0) n++;
    this.combat.reserve = this.alive ? Math.max(0, F().poolSlots - n) : 0;
  }
  private placeParts() {
    for (const p of FORGE_PARTS) {
      const e = this.part(p);
      if (!e) continue;
      this.partPos(p, tmpP);
      e.x = tmpP.x; e.y = tmpP.y; e.z = tmpP.z; e.vx = 0; e.vy = 0; e.vz = 0;
      e.yaw = this.dir; e.facingYaw = this.dir;
    }
  }

  /** Abschüsse aus dem Kampf übernehmen (vor dem Schritt) */
  private syncParts() {
    const C = F();
    for (const p of FORGE_PARTS) {
      if (this.ids[p] < 0) continue;
      const e = this.combat.get(this.ids[p]);
      if (e) { this.hp[p] = Math.max(0, e.hp); continue; }
      this.ids[p] = -1; this.hp[p] = 0; this.down[p] = true;
      this.bellowsOrder.push(p);
      if (p === 'core') { this.cool(); return; }
      const got = this.sim.credit(C.bellowsReward);
      this.partPos(p, tmpP);
      this.events.push({ kind: 'bellowsDown', part: p, x: tmpP.x, y: tmpP.y, z: tmpP.z, energy: got });
      // 10.3: Glühen −bellowsGlowCutBars Takte ab dem nächsten Zyklus (eingefroren)
      if (this.bellowsUp === 0) this.startRise();
    }
  }

  private startRise() {
    for (const p of BELLOWS) this.removePart(p);
    this.phase = 3; this.state = 'rising'; this.riseT = 0; this.p3At = this.t;
    this.rx0 = this.x; this.rz0 = this.z; this.rt0 = this.top;
    this.breath = 'glow';
    this.events.push({ kind: 'forgePhase', phase: 3 });
  }
  private openP3() {
    const C = F();
    this.state = 'open';
    this.spawnPart('core');
    this.nextSlag = C.slag.everyP3 * 0.5;
    this.nextSoarP3 = C.soarersP3[1] * 0.5;
    this.nextClampP3 = C.firstClampP3;
    this.events.push({ kind: 'forgeOpen' });
  }
  private cool() {
    for (const p of FORGE_PARTS) this.removePart(p);
    this.state = 'cool'; this.coolT = 0; this.downAt = this.t;
    this.combat.reserve = 0;
    this.events.push({ kind: 'forgeDown', x: this.x, y: this.top, z: this.z });
  }

  // ----- Debug -----
  /** forgePhase(3): alle Bälge auf 0 (Aufstieg beginnt im nächsten Schritt) */
  forcePhase3() {
    if (!this.alive || this.phase === 3) return;
    for (const p of BELLOWS) { this.hp[p] = 0; const e = this.part(p); if (e) e.hp = 0; }
    for (const p of BELLOWS) if (!this.down[p]) { this.down[p] = true; this.bellowsOrder.push(p); this.removePart(p); this.hp[p] = 0; }
    this.startRise();
  }
  /** forgeBreathe(): Atemfenster jetzt (Vorwarnung übersprungen) */
  forceBreathe() { if (this.alive && this.phase === 2 && this.breath !== 'breathe') this.ct = this.glowLen() - 1e-6; }
  /** damageForge(part, hp): Schaden an einem Teil – auch geschlossen (Test) */
  damagePart(p: ForgePart, n: number): boolean {
    if (!this.alive || this.down[p]) return false;
    const e = this.part(p);
    if (e) { this.combat.damageEnemy(e.id, n, 'debug'); return true; }
    this.hp[p] = Math.max(0, this.hp[p] - n);
    if (this.hp[p] <= 1e-9) {
      if (p === 'core') { if (this.phase === 3) { this.down.core = true; this.bellowsOrder.push(p); this.cool(); } else this.hp.core = 1; return true; }
      this.down[p] = true; this.bellowsOrder.push(p);
      const got = this.sim.credit(F().bellowsReward);
      this.partPos(p, tmpP);
      this.events.push({ kind: 'bellowsDown', part: p, x: tmpP.x, y: tmpP.y, z: tmpP.z, energy: got });
      if (this.bellowsUp === 0) this.startRise();
    }
    return true;
  }

  step(h: number) {
    if (!this.active) return;
    const C = F();
    this.t += h;
    if (this.state === 'cool') {
      this.coolT += h;
      // Erkalten coolTime s, dann Sinken crashTime s in die Glut
      if (this.coolT > C.coolTime) this.top -= (C.riseTop - C.top) / C.crashTime * h * 0.5;
      if (this.coolT >= C.coolTime + C.crashTime) { this.state = 'gone'; this.events.push({ kind: 'forgeGone' }); }
      return;
    }
    this.syncParts();
    if ((this.state as ForgeState) === 'cool') return;
    if (this.state === 'deep') this.stepBreath(h);
    else if (this.state === 'rising') {
      this.riseT += h;
      const k = Math.min(1, this.riseT / C.riseTime), e = k * k * (3 - 2 * k);
      const r0 = Math.hypot(this.rx0, this.rz0), r = r0 + (C.riseDist - r0) * e;
      this.x = Math.cos(this.dir) * r; this.z = Math.sin(this.dir) * r;
      this.top = this.rt0 + (this.combat.world.heartBase + C.riseTop - this.rt0) * e;
      this.coreLift = e;
      if (k >= 1) this.openP3();
    } else if (this.state === 'open') this.stepP3(h);
    this.updateReserve();
    this.placeParts();
  }

  /** Phase 2: Atem-Rhythmus, Schlacke im Glühen, Segler je Glühen, Begleitung je Zyklus, Ermüdung */
  private stepBreath(h: number) {
    const C = F();
    this.ct += h;
    const g = this.glowLen(), warnAt = g - C.warnBars * forgeBar();
    if (this.breath === 'glow' && this.ct >= warnAt - 1e-9) { this.breath = 'warn'; this.events.push({ kind: 'breathWarn' }); }
    if (this.breath === 'warn' && this.ct >= g - 1e-9) {
      this.breath = 'breathe';
      this.breaths++;
      if (this.breathStarts.length < 64) this.breathStarts.push(this.t);
      for (const p of BELLOWS) this.spawnPart(p);
      this.events.push({ kind: 'breathe', n: this.breaths });
    }
    if (this.breath === 'breathe' && this.ct >= this.cycleLen() - 1e-9) {
      for (const p of BELLOWS) this.removePart(p);
      this.ct -= this.cycleLen();
      if (this.ct < 0) this.ct = 0;
      this.cycle++;
      this.breath = 'glow';
      this.freezeGlow();
      // 10.3 Ermüdung: ab dem tireFrom. Atemfenster steigt die Esse je Zyklus um tireRise m
      if (this.breaths >= C.tireFrom && this.rise < forgeRiseMax()) {
        const step = Math.min(C.tireRise, forgeRiseMax() - this.rise);
        this.rise += step; this.top += step;
        this.events.push({ kind: 'tire', rise: this.rise });
      }
      this.events.push({ kind: 'glow', cycle: this.cycle });
      this.escort();
    }
    if (this.breath !== 'breathe') {
      this.nextSlag -= h;
      if (this.nextSlag <= 0) { this.nextSlag += C.slag.every; this.throwSlag(Math.max(1, C.slag.count - (BELLOWS.length - this.bellowsUp))); }
    }
  }

  /** Begleitung des Zyklus (10.5): escort-Ereignis für die Mission, Segler aus den Schloten */
  private escort() {
    const E = TUNING.missions.m10.escort, C = F();
    const c = this.cycle + 1;
    const clusters = C.clampEveryOther && c % 2 === 0 ? 1 : 0;
    this.events.push({ kind: 'escort', cycle: c, swarmers: E.swarmers, bombers: c >= E.bomberFrom ? E.bombers : 0, clusters, dir: this.rng() * 360 });
    this.spawnSoarers(C.soarersPerGlow);
  }

  private stepP3(h: number) {
    const C = F();
    this.nextSlag -= h;
    if (this.nextSlag <= 0) { this.nextSlag += C.slag.everyP3; this.throwSlag(C.slag.count); }
    this.nextSoarP3 -= h;
    if (this.nextSoarP3 <= 0) { this.nextSoarP3 += C.soarersP3[1]; this.spawnSoarers(C.soarersP3[0]); }
    this.nextClampP3 -= h;
    if (this.nextClampP3 <= 0) {
      this.nextClampP3 += C.clampEveryP3;
      this.events.push({ kind: 'escort', cycle: -1, swarmers: 0, bombers: 0, clusters: 1, dir: this.rng() * 360 });
    }
  }

  /** Segler aus den Schloten (steigen in den Riffsäulen auf) */
  private spawnSoarers(n: number) {
    let k = 0;
    const hpMul = this.phase === 3 ? TUNING.missions.m10.p3.soarerHp : this.escortHp;
    for (let i = 0; i < n; i++) {
      this.chimneyPos(i % 3, tmpP);
      const a = this.rng() * Math.PI * 2;
      const id = this.combat.spawn('soarer', tmpP.x + Math.cos(a) * 2, tmpP.y + 2, tmpP.z + Math.sin(a) * 2, { wave: this.wave, yaw: a, hpMul });
      if (id >= 0) k++;
    }
    this.soarersOut += k;
    if (k > 0) this.events.push({ kind: 'soarers', n: k });
  }

  /**
   * 10.3 Schlackenbogen: n Brocken aus den Schloten auf Gebäude (gewichtet nach Höhe) oder freien Boden (groundShare), nie auf den
   * Herzstein, nie ≤ figureClear m an der Figur, je Bogen verschiedene Ziele. Flugzeit flight s (ballistisch mit Bomben-Schwerkraft),
   * Schlackenmal warn s vor dem Einschlag (Ereignis slagWarn mit Verzögerung über die Ansicht: Mal ab flight − warn).
   */
  private throwSlag(n: number) {
    const S = F().slag, B = TUNING.enemies.bomb;
    let k = 0;
    for (let i = 0; i < n && i < 16; i++) {
      if (!this.pickSlag(k)) continue;
      const tx = this.slagPts[k * 3], ty = this.slagPts[k * 3 + 1], tz = this.slagPts[k * 3 + 2];
      this.chimneyPos(i % 3, tmpP);
      const T = S.flight, g = B.gravity;
      const vx = (tx - tmpP.x) / T, vz = (tz - tmpP.z) / T, vy = (ty - tmpP.y + 0.5 * g * T * T) / T;
      if (!this.combat.throwSlag(tmpP.x, tmpP.y, tmpP.z, vx, vy, vz, this.wave, S.damage * TUNING.mission.difficulty.enemyDamage, S.splash)) continue;
      this.events.push({ kind: 'slagWarn', i: k, x: tx, y: ty, z: tz, socket: this.slagSock[k] });
      k++;
    }
    this.slagThrown += k;
    if (k > 0) this.events.push({ kind: 'slagThrow', n: k });
  }

  /** Ziel k des Bogens wählen (slagPts/slagSock); false = keins */
  private pickSlag(k: number): boolean {
    const S = F().slag, socks = this.sim.sockets;
    if (this.rng() >= S.groundShare) {
      // Gebäude nach Höhe (wie Blitzziele, M7 4.3)
      let sum = 0;
      for (const s of socks) if (this.slagOk(s.id, k) && this.slagClear(s.x, s.z, k)) sum += TUNING.build.buildings[s.type!].collider.height;
      if (sum > 0) {
        let r = this.rng() * sum;
        for (const s of socks) {
          if (!this.slagOk(s.id, k) || !this.slagClear(s.x, s.z, k)) continue;
          r -= TUNING.build.buildings[s.type!].collider.height;
          if (r <= 0) {
            this.slagPts[k * 3] = s.x; this.slagPts[k * 3 + 1] = this.combat.world.socketBase(s.id) + TUNING.build.socketHeight; this.slagPts[k * 3 + 2] = s.z;
            this.slagSock[k] = s.id;
            return true;
          }
        }
      }
    }
    for (let it = 0; it < 16; it++) {
      const a = this.rng() * Math.PI * 2, d = S.groundR[0] + (S.groundR[1] - S.groundR[0]) * Math.sqrt(this.rng());
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.hypot(x, z) < TUNING.heart.radius + S.splash) continue;
      if (!this.slagClear(x, z, k)) continue;
      const y = this.combat.world.groundAt(x, z);
      if (y === null) continue;
      this.slagPts[k * 3] = x; this.slagPts[k * 3 + 1] = y; this.slagPts[k * 3 + 2] = z;
      this.slagSock[k] = -1;
      return true;
    }
    return false;
  }
  /** Ziel (x, z) frei von den schon gewählten Zielen 0..k−1 (Splitter) und von der Figur */
  private slagClear(x: number, z: number, k: number): boolean {
    const S = F().slag, p = this.combat.player;
    for (let j = 0; j < k; j++) if (Math.hypot(x - this.slagPts[j * 3], z - this.slagPts[j * 3 + 2]) < S.splash * 2) return false;
    return !p || Math.hypot(x - p.x, z - p.z) > S.figureClear;
  }
  private slagOk(id: number, k: number): boolean {
    const s = this.sim.sockets[id];
    if (!s || !s.type || (s.state !== 'ready' && s.state !== 'building')) return false;
    for (let j = 0; j < k; j++) if (this.slagSock[j] === id) return false;
    return true;
  }

  /**
   * 10.3 Sog im Atmen: Beschleunigung (m/s²) zur Esse für einen Gleiter an (x, y, z) im Umkreis suck.radius m um die Mitte der Glocke;
   * sonst 0. Schreibt nach out, gibt die Stärke zurück.
   */
  suck(x: number, y: number, z: number, out: { x: number; y: number; z: number }): number {
    out.x = 0; out.y = 0; out.z = 0;
    if (!this.alive || this.phase !== 2 || this.breath !== 'breathe') return 0;
    const S = F().suck, cy = this.top - F().height / 2;
    const dx = this.x - x, dy = cy - y, dz = this.z - z, d = Math.hypot(dx, dy, dz);
    if (d > S.radius || d < 1e-3) return 0;
    out.x = dx / d * S.accel; out.y = dy / d * S.accel; out.z = dz / d * S.accel;
    return S.accel;
  }

  /** Punkt (x, y, z) mit Abstand pad in der Hülle (Glocke)? */
  inHull(x: number, y: number, z: number, pad = 0): boolean {
    if (!this.active || this.state === 'gone') return false;
    const dy = y - this.top;
    if (dy > pad || dy < -F().height - pad) return false;
    const r = hullRadius(Math.min(0, Math.max(-F().height, dy))), d2 = (x - this.x) ** 2 + (z - this.z) ** 2;
    if (d2 >= (r + pad) * (r + pad)) return false;
    // oben offene Schale (Wand bowlWall m, Grund bei bowlDepth × Höhe): innen frei – der Kaltherd liegt am Grund
    const C = F(), ri = r - C.bowlWall - pad;
    if (dy > -C.height * C.bowlDepth + pad && ri > 0 && d2 < ri * ri) return false;
    // offene Teile (Balg-Membran, Kaltherd) sind Trefferflächen, keine Hülle: ihre Trefferkugel spart die Hülle aus
    for (const p of FORGE_PARTS) {
      if (this.ids[p] < 0) continue;
      this.partPos(p, tmpH);
      const rr = C.parts[p].r;
      if ((x - tmpH.x) ** 2 + (y - tmpH.y) ** 2 + (z - tmpH.z) ** 2 < rr * rr) return false;
    }
    return true;
  }
  /**
   * Review 7: Punkt (Gleiter, Radius pad) steckt in der Wand (z. B. weil die Esse beim Aufstieg oder bei der Ermüdung unter ihm anhebt)?
   * Dann nach out den nächsten freien Punkt waagrecht außen an der Wand bzw. über der Krone; false = frei.
   */
  pushOut(x: number, y: number, z: number, pad: number, out: { x: number; y: number; z: number }): boolean {
    if (!this.inHull(x, y, z, pad)) return false;
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz);
    const ux = d > 1e-3 ? dx / d : 1, uz = d > 1e-3 ? dz / d : 0;
    const dy = Math.min(0, Math.max(-F().height, y - this.top));
    const toSide = hullRadius(dy) + pad + 0.5 - d, toTop = this.top + pad + 0.5 - y;
    if (toTop < toSide) { out.x = x; out.y = this.top + pad + 0.5; out.z = z; }
    else { out.x = this.x + ux * (hullRadius(dy) + pad + 0.5); out.y = y; out.z = this.z + uz * (hullRadius(dy) + pad + 0.5); }
    return true;
  }
  /**
   * Strecke a→b gegen die Hülle (Proben höchstens castStep m auseinander, mindestens 2, höchstens 200): Anteil t ∈ [0, 1] des ersten
   * Eintritts (−1 = frei) und nach außen zeigende Normale in out. Für Gleiter-Kollision (pad = Kollisionsradius), abprallende Schüsse
   * und die Sichtlinie der Türme (Wände sind bowlWall m dick).
   */
  castHull(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad: number, out: { nx: number; ny: number; nz: number }): number {
    if (!this.active || this.state === 'gone') return -1;
    const C = F();
    // grober Vorfilter: Kugel um die Glocke
    const cy = this.top - C.height / 2, R = Math.hypot(C.hullTop, C.height / 2) + pad;
    const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, by - ay, bz - az);
    if (Math.hypot(mx - this.x, my - cy, mz - this.z) > R + L / 2) return -1;
    const n = Math.max(2, Math.min(200, Math.ceil(L / C.castStep)));
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (!this.inHull(x, y, z, pad)) continue;
      const dx = x - this.x, dz = z - this.z, r = Math.hypot(dx, dz) || 1;
      // Schalengrund (innen, von oben getroffen) bzw. Krone: Normale nach oben, sonst waagrecht nach außen
      const inner = r < hullRadius(Math.min(0, y - this.top)) - C.bowlWall;
      if (y > this.top - 1 || inner) { out.nx = 0; out.ny = 1; out.nz = 0; } else { out.nx = dx / r; out.ny = 0; out.nz = dz / r; }
      return Math.max(0, (i - 1) / n);
    }
    return -1;
  }
}

const tmpP = { x: 0, y: 0, z: 0 };
const tmpH = { x: 0, y: 0, z: 0 };
